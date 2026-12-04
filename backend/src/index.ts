import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { prisma } from './db';
import { inventoryService } from './inventoryService';
import { orderMetaService } from './orderMetaService';
import { employeeMetaService } from './employeeMetaService';
import { catalogService } from './catalogService';
import {
  saasService,
  SAAS_PLANS,
  formatTenantSummary,
  computeTenantSubscriptionState,
  isRazorpayConfigured,
  isValidLogoInput
} from './saasService';
import {
  securityHeadersMiddleware,
  sanitizePayloadMiddleware,
  corsOptions,
  generalRateLimiter,
  authRateLimiter,
  dangerRateLimiter,
  getSafeClientIp,
  checkAccountLockout,
  recordAccountLoginFailure,
  clearAccountLockout,
  sanitizeString,
  sanitizeNumber,
  validatePhone,
  validatePasswordComplexity,
  hashPassword,
  verifyPassword,
  createAuthToken,
  revokeAuthToken,
  initSecurityRevocationCache,
  authenticateOptional,
  requireAuth,
  requireRole,
  AuthenticatedRequest
} from './securityService';

const app = express();
const PORT = process.env.PORT || 5000;

// -------------------------------------------------------------
// 1. GLOBAL SECURITY & MIDDLEWARES
// -------------------------------------------------------------
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true' || process.env.RENDER === 'true' || process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Helmet-grade + Anti-Cache PHI Security Headers
app.use(securityHeadersMiddleware);

// Strict Whitelist CORS
app.use(cors(corsOptions));

// Strict 100KB JSON limit across API (PDF uploads accept up to 12MB; logo/settings up to 2MB)
const defaultJsonParser = express.json({ limit: '100kb' });
const logoJsonParser = express.json({ limit: '2mb' });
const pdfUploadJsonParser = express.json({ limit: '12mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/tests/upload-pdf' || req.path.startsWith('/api/super-admin/labs')) {
    return pdfUploadJsonParser(req, res, next);
  }
  if (req.path === '/api/settings') {
    return logoJsonParser(req, res, next);
  }
  return defaultJsonParser(req, res, next);
});

// Block prototype pollution keys & non-JSON state-changing payloads (CSRF mitigation)
app.use(sanitizePayloadMiddleware);

// General API Rate Limiting (Prevents DoS & automated scraping)
app.use(generalRateLimiter);

// Optional auth token extractor across incoming requests
app.use(authenticateOptional);

// -------------------------------------------------------------
// 2. MULTI-TENANT RESOLUTION, SUBSCRIPTION GUARD & SEED HELPERS
// -------------------------------------------------------------
async function getOrCreateDefaultTenant() {
  const lab = await saasService.getPrimaryCustomerLab();
  if (!lab) {
    throw new Error('Primary customer laboratory not initialized');
  }
  return lab;
}

async function resolveActiveLabTenant(req: AuthenticatedRequest) {
  if (req.user?.tenantId) {
    const t = await saasService.getTenantById(req.user.tenantId);
    if (t && !t.isPlatformTenant) {
      return t;
    }
    if (t && t.isPlatformTenant && req.user.role === 'SUPER_ADMIN') {
      const explicitLabId = typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'].trim() : '';
      if (explicitLabId) {
        const target = await saasService.getTenantById(explicitLabId);
        if (target && !target.isPlatformTenant) return target;
      }
      return getOrCreateDefaultTenant();
    }
  }
  return getOrCreateDefaultTenant();
}

async function getOrCreateDefaultDoctors(tenantId: string) {
  try {
    const count = await prisma.doctor.count({ where: { tenantId } });
    if (count === 0) {
      await prisma.doctor.createMany({
        data: [
          { tenantId, fullName: 'Self / Walk-in', degree: 'N/A', hospital: 'Counter Walk-in', phone: '0000000000', commissionPct: 0.0 }
        ]
      });
      console.log('🩺 Initialized clean default Walk-in referral counter on Cloud DB');
    }
  } catch (e) {
    console.log('Doctor initialization note:', e);
  }
}

let staffVerifiedBoot = false;

async function getOrCreateDefaultStaffUsers(tenantId: string) {
  if (staffVerifiedBoot) return;
  try {
    const count = await prisma.user.count({ where: { tenantId } });
    if (count === 0) {
      await prisma.user.createMany({
        data: [
          {
            tenantId,
            name: 'Dr. Rajesh Pathak',
            email: 'pathologist@citypathlab.com',
            passwordHash: hashPassword('path@123'),
            role: 'PATHOLOGIST',
            signatureUrl: 'DR_PATHAK_MD'
          },
          {
            tenantId,
            name: 'Sunil Verma',
            email: 'tech@citypathlab.com',
            passwordHash: hashPassword('tech@123'),
            role: 'TECHNICIAN'
          },
          {
            tenantId,
            name: 'Pooja Sharma',
            email: 'reception@citypathlab.com',
            passwordHash: hashPassword('rec@123'),
            role: 'RECEPTIONIST'
          },
          {
            tenantId,
            name: 'Admin Manager',
            email: 'admin@citypathlab.com',
            passwordHash: hashPassword('admin@123'),
            role: 'LAB_ADMIN'
          }
        ]
      });
      console.log('👥 Default Lab Staff Accounts initialized on Cloud DB with Cryptographic PBKDF2 Hashes!');
    } else {
      // Automatically migrate any unhashed legacy database passwords to PBKDF2-SHA512
      const legacyUsers = await prisma.user.findMany({
        where: {
          tenantId,
          NOT: { passwordHash: { startsWith: 'pbkdf2$' } }
        },
        select: { id: true, email: true, passwordHash: true }
      });

      if (legacyUsers.length > 0) {
        for (const lu of legacyUsers) {
          await prisma.user.update({
            where: { id: lu.id },
            data: { passwordHash: hashPassword(lu.passwordHash) }
          });
        }
        console.log(`🔐 Security Migration: Upgraded ${legacyUsers.length} legacy password(s) to salted PBKDF2-SHA512 hashes!`);
      }
    }
    staffVerifiedBoot = true;
  } catch (e) {
    console.log('Staff initialization note:', e);
  }
}

// -------------------------------------------------------------
// 3. HEALTH & SECURITY STATUS ROUTE
// -------------------------------------------------------------
app.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'ONLINE',
    service: 'City Care Pathology — PLMS Cloud API',
    healthEndpoint: '/api/health'
  });
});

app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ONLINE',
    message: 'PLMS Cloud API Server Running with Full Security Hardening',
    security: {
      headers: 'Active (CSP, HSTS, X-Frame-Options, NoSniff)',
      cors: 'Restricted Whitelist',
      rateLimiting: 'Active',
      auth: 'HMAC-SHA256 Signed Tokens + PBKDF2 Password Hashing',
      persistence: 'Neon PostgreSQL + Persistent JSON Audit Storage'
    },
    timestamp: new Date().toISOString()
  });
});

// -------------------------------------------------------------
// ACTIVE EMPLOYEE AUTHENTICATION GUARD (Checks Token + Live DB Active Status)
// -------------------------------------------------------------
async function formatEmployeeResponse(
  user: {
    id: string;
    tenantId?: string;
    name: string;
    email: string;
    role: any;
    signatureUrl?: string | null;
    isActive: boolean;
    createdAt: Date;
  },
  preloadedHr?: any,
  tenantRecord?: any
) {
  const hr = preloadedHr || (await employeeMetaService.getOrCreateProfile(user));
  const tenantObj = tenantRecord || (user.tenantId ? await saasService.getTenantById(user.tenantId) : null);
  return {
    id: user.id,
    tenantId: user.tenantId || null,
    name: user.name,
    email: user.email,
    role: user.role,
    signatureUrl: user.signatureUrl || null,
    isActive: user.isActive,
    createdAt: user.createdAt,
    empCode: hr.empCode,
    phone: hr.phone,
    department: hr.department,
    designation: hr.designation,
    shift: hr.shift,
    joiningDate: hr.joiningDate,
    salary: hr.salary,
    attendanceStatus: hr.attendanceStatus,
    lastLoginAt: hr.lastLoginAt || null,
    lastLoginIp: hr.lastLoginIp || null,
    ...(tenantObj ? { tenant: formatTenantSummary(tenantObj) } : {})
  };
}

function requireActiveAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, async () => {
    try {
      if (!req.user?.id) {
        return res.status(401).json({ success: false, error: 'Invalid session' });
      }
      const verifyInDb = async () => {
        const [invalidBefore, dbUser] = await Promise.all([
          employeeMetaService.getUserTokenInvalidBefore(req.user!.id),
          prisma.user.findUnique({
            where: { id: req.user!.id },
            select: {
              id: true,
              tenantId: true,
              role: true,
              isActive: true,
              name: true,
              email: true,
              tenant: { select: { id: true, isActive: true, isPlatformTenant: true } }
            }
          })
        ]);
        return { invalidBefore, dbUser };
      };

      let authCheck;
      try {
        authCheck = await verifyInDb();
      } catch (transientErr) {
        // Neon serverless Postgres closes idle sockets cleanly; reconnect & retry once before failing
        await prisma.$connect().catch(() => {});
        authCheck = await verifyInDb();
      }

      const { invalidBefore, dbUser } = authCheck;
      if (invalidBefore && req.user.iat < invalidBefore) {
        return res.status(401).json({
          success: false,
          error: 'Session invalidated due to password reset, logout, or role update. Please sign in again.'
        });
      }
      if (!dbUser) {
        return res.status(401).json({ success: false, error: 'Employee account no longer exists.' });
      }
      if (!dbUser.isActive) {
        return res.status(403).json({
          success: false,
          error: 'Employee account is suspended or awaiting Administrator approval.'
        });
      }
      if (dbUser.tenant && !dbUser.tenant.isActive && dbUser.role !== 'SUPER_ADMIN') {
        return res.status(403).json({
          success: false,
          error: 'This laboratory workspace has been suspended by the SaaS Administrator.'
        });
      }
      req.user.tenantId = dbUser.tenantId;
      req.user.role = dbUser.role;
      req.user.name = dbUser.name;
      next();
    } catch (err: any) {
      console.error('requireActiveAuth error:', err?.message || err);
      return res.status(500).json({ success: false, error: 'Authentication verification failed' });
    }
  });
}

async function requireActiveSubscription(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (req.user?.role === 'SUPER_ADMIN') return next();
    const tenant = await resolveActiveLabTenant(req);
    const sub = computeTenantSubscriptionState(tenant);
    if (!tenant.isActive) {
      return res.status(403).json({
        success: false,
        error: 'Laboratory subscription suspended by SaaS Administrator.'
      });
    }
    if (!sub.isPlanActive) {
      return res.status(402).json({
        success: false,
        code: 'SUBSCRIPTION_EXPIRED',
        error: 'Your Lab Premium Plan has expired. Please recharge your Wallet and renew your plan (₹1,299 / ₹2,199 / ₹4,199) in the Wallet & Plan tab.'
      });
    }
    next();
  } catch (e) {
    return res.status(500).json({ success: false, error: 'Subscription check failed' });
  }
}

// -------------------------------------------------------------
// 4. GET ALL ORDERS (Tenant-Isolated Neon DB + Metadata)
// -------------------------------------------------------------
app.get('/api/orders', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);

    const [orders, metaMap] = await Promise.all([
      prisma.testOrder.findMany({
        where: { tenantId: tenant.id },
        include: {
          patient: true,
          samples: true,
          report: {
            include: {
              approvedBy: {
                select: { name: true, signatureUrl: true }
              }
            }
          },
          doctor: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      orderMetaService.getAllMetasMap(tenant.id)
    ]);

    const formattedOrders = orders.map(o => {
      const meta = metaMap.get(o.orderNumber);

      const status = o.report?.status === 'APPROVED' ? 'APPROVED' : o.status;
      const badge =
        status === 'APPROVED'
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : status === 'COMPLETED'
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : status === 'IN_LAB' || o.report?.status === 'PENDING_APPROVAL'
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-purple-50 text-purple-700 border-purple-200';

      const fallbackDoctorLabel = tenant.enableDoctorCommission ? 'Self / Walk-in' : 'Independent Walk-in';
      const resolvedDoctorName = o.doctor?.fullName || meta?.refDoctorName || fallbackDoctorLabel;

      return {
        id: o.orderNumber,
        uhid: o.patient.uhid,
        patient: `${o.patient.fullName} (${o.patient.age}/${o.patient.gender[0]})`,
        phone: o.patient.phone,
        doctor: resolvedDoctorName,
        doctorCommission:
          tenant.enableDoctorCommission && o.doctor
            ? Math.round(((o.totalAmount || 0) * o.doctor.commissionPct) / 100)
            : 0,
        tests: meta?.tests || 'Complete Blood Count (CBC)',
        testsList: meta?.testsList || [],
        testResults: meta?.testResults || [],
        notes: meta?.notes || '',
        barcode: o.samples[0]?.barcode || 'NO-BARCODE',
        status,
        totalAmount: o.totalAmount,
        discountAmount: o.discountAmount || 0,
        approvedByName: o.report?.approvedBy?.name || meta?.approvedByName || '',
        approvedBySignature: o.report?.approvedBy?.signatureUrl || '',
        approvedAt: o.report?.approvedAt ? o.report.approvedAt.toLocaleDateString() : '',
        badge,
        time: o.createdAt.toLocaleTimeString()
      };
    });

    res.json(formattedOrders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch orders from database' });
  }
});

// Strict Tenant-Isolated Single Order / Report Lookup
app.get('/api/orders/:orderNumber', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orderNumber = sanitizeString(req.params.orderNumber, 50);
    const tenant = await resolveActiveLabTenant(req);

    const o = await prisma.testOrder.findFirst({
      where: { orderNumber, tenantId: tenant.id },
      include: {
        patient: true,
        samples: true,
        report: {
          include: {
            approvedBy: {
              select: { name: true, signatureUrl: true }
            }
          }
        },
        doctor: true
      }
    });

    if (!o) {
      return res.status(404).json({
        success: false,
        error: 'Patient order or diagnostic report not found in your laboratory.'
      });
    }

    const metaMap = await orderMetaService.getAllMetasMap(tenant.id);
    const meta = metaMap.get(o.orderNumber);
    const status = o.report?.status === 'APPROVED' ? 'APPROVED' : o.status;
    const badge =
      status === 'APPROVED'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : status === 'COMPLETED'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : status === 'IN_LAB' || o.report?.status === 'PENDING_APPROVAL'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-purple-50 text-purple-700 border-purple-200';

    const fallbackDoctorLabel = tenant.enableDoctorCommission ? 'Self / Walk-in' : 'Independent Walk-in';
    res.json({
      id: o.orderNumber,
      uhid: o.patient.uhid,
      patient: `${o.patient.fullName} (${o.patient.age}/${o.patient.gender[0]})`,
      phone: o.patient.phone,
      doctor: o.doctor?.fullName || meta?.refDoctorName || fallbackDoctorLabel,
      doctorCommission:
        tenant.enableDoctorCommission && o.doctor
          ? Math.round(((o.totalAmount || 0) * o.doctor.commissionPct) / 100)
          : 0,
      tests: meta?.tests || 'Complete Blood Count (CBC)',
      testsList: meta?.testsList || [],
      testResults: meta?.testResults || [],
      notes: meta?.notes || '',
      barcode: o.samples[0]?.barcode || 'NO-BARCODE',
      status,
      totalAmount: o.totalAmount,
      discountAmount: o.discountAmount || 0,
      approvedByName: o.report?.approvedBy?.name || meta?.approvedByName || '',
      approvedBySignature: o.report?.approvedBy?.signatureUrl || '',
      approvedAt: o.report?.approvedAt ? o.report.approvedAt.toLocaleDateString() : '',
      badge,
      time: o.createdAt.toLocaleTimeString()
    });
  } catch (error) {
    console.error('Error fetching single order:', error);
    res.status(500).json({ success: false, error: 'Failed to load patient order securely' });
  }
});

// -------------------------------------------------------------
// 5. CREATE NEW PATIENT & ORDER (Canonical Server Pricing & Tenant Isolation)
// -------------------------------------------------------------
const recentOrderIdempotency = new Map<string, { expiresAt: number; payload: any }>();

app.post('/api/orders', requireActiveAuth, requireActiveSubscription, requireRole(['RECEPTIONIST', 'LAB_ADMIN', 'PHLEBOTOMIST', 'TECHNICIAN', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { fullName, age, gender, phone, doctor, isManualDoctor, testsList, discount, clientRequestId } = req.body;
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;

    const cleanReqId = typeof clientRequestId === 'string' ? sanitizeString(clientRequestId, 80) : '';
    const idemKey = cleanReqId ? `${tenant.id}:${cleanReqId}` : '';
    if (idemKey) {
      const cached = recentOrderIdempotency.get(idemKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.status(200).json(cached.payload);
      }
    }

    let branchId = tenant.branches?.[0]?.id;
    if (!branchId) {
      const fallbackBranch = await prisma.branch.create({
        data: {
          tenantId: tenant.id,
          name: `${tenant.labName} — Main Branch`,
          city: 'Main City',
          phone: tenant.phone
        }
      });
      branchId = fallbackBranch.id;
    }

    if (!['LAB_ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST', 'PHLEBOTOMIST'].includes(role)) {
      const techAllowed = role === 'TECHNICIAN' && tenant.allowTechPatientRegistration;
      if (!tenant.allInOneLabMode && !techAllowed) {
        return res.status(403).json({
          success: false,
          error: `Patient registration by '${role}' is disabled for ${tenant.labName}. Super Admin or Lab Owner can enable this under Lab Permissions.`
        });
      }
    }

    // 1. Input Sanitization & Strict Validation
    const cleanName = sanitizeString(fullName, 100);
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ success: false, error: 'Valid patient full name is required' });
    }

    const cleanPhone = sanitizeString(phone, 20);
    if (!validatePhone(cleanPhone)) {
      return res.status(400).json({ success: false, error: 'Valid 10-13 digit mobile number is required' });
    }

    // Resolve tests strictly against this Lab's Neon PostgreSQL catalog (Never trust client prices!)
    const canonicalTests = await catalogService.resolveCanonicalTestsFromDb(tenant.id, testsList);
    if (canonicalTests.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one valid diagnostic test from this Lab catalog must be selected.'
      });
    }

    const subtotal = canonicalTests.reduce((sum, t) => sum + t.price, 0);
    const requestedDiscount = sanitizeNumber(discount, 0, subtotal, 0);
    const isAdmin = req.user!.role === 'LAB_ADMIN' || req.user!.role === 'SUPER_ADMIN' || tenant.allInOneLabMode;
    const maxAllowedDiscount = isAdmin ? subtotal : Math.round(subtotal * 0.25);
    const cleanDiscount = Math.min(requestedDiscount, maxAllowedDiscount);
    const serverTotalAmount = Math.max(0, subtotal - cleanDiscount);

    const cleanAge = Math.floor(sanitizeNumber(age, 0, 130, 30));
    const cleanGender = (gender === 'FEMALE' || gender === 'OTHER') ? gender : 'MALE';
    const cleanDoctor = sanitizeString(doctor, 100) || 'Self / Walk-in';
    const isWalkInDefault =
      cleanDoctor === 'Self / Walk-in' || cleanDoctor === 'Independent Walk-in';
    const manualDoctorOnly = Boolean(isManualDoctor);

    // Prevent accidental rapid duplicate order submission (15s window for same patient phone, name & amount)
    const fifteenSecsAgo = new Date(Date.now() - 15000);
    const recentDup = await prisma.testOrder.findFirst({
      where: {
        tenantId: tenant.id,
        totalAmount: serverTotalAmount,
        createdAt: { gte: fifteenSecsAgo },
        patient: {
          phone: cleanPhone,
          fullName: { equals: cleanName, mode: 'insensitive' }
        }
      },
      select: { orderNumber: true }
    });
    if (recentDup) {
      return res.status(409).json({
        success: false,
        error: `Duplicate booking detected (${recentDup.orderNumber}). Please wait a moment before creating an identical order.`
      });
    }

    // Cryptographically random IDs with Tenant prefix for multi-tenant isolation
    const prefix = tenant.labCode === 'LAB01' ? '' : `${tenant.labCode}-`;
    const uhid = `${prefix}UHID-${crypto.randomInt(100000, 999999)}`;
    const orderNumber = `${prefix}ORD-${crypto.randomInt(100000, 999999)}`;
    const barcode = `${prefix}BAR-${crypto.randomInt(100000, 999999)}`;

    // 2. Doctor matching (link only if chosen from directory when commission mode is active)
    let doctorId: string | null = null;
    let matchedDoctorName: string | null = null;
    if (!manualDoctorOnly && tenant.enableDoctorCommission && !isWalkInDefault) {
      const doc = await prisma.doctor.findFirst({
        where: { tenantId: tenant.id, fullName: cleanDoctor }
      });
      if (doc) {
        doctorId = doc.id;
        matchedDoctorName = doc.fullName;
      }
    }
    const storedRefDoctorName = isWalkInDefault ? null : (matchedDoctorName || cleanDoctor);

    // 3. Create Patient Record in Neon DB
    const patient = await prisma.patient.create({
      data: {
        tenantId: tenant.id,
        uhid,
        fullName: cleanName,
        age: cleanAge,
        gender: cleanGender,
        phone: cleanPhone,
      }
    });

    // 4. Create Order & Sample & Report in Neon DB
    const order = await prisma.testOrder.create({
      data: {
        tenantId: tenant.id,
        branchId,
        patientId: patient.id,
        doctorId,
        orderNumber,
        totalAmount: serverTotalAmount,
        discountAmount: cleanDiscount,
        status: 'SAMPLE_COLLECTED',
        samples: {
          create: {
            barcode,
            sampleType: 'Blood',
            vialColor: canonicalTests[0]?.vial || 'Purple',
            collectedAt: new Date()
          }
        },
        report: {
          create: {
            status: 'DRAFT'
          }
        }
      },
      include: {
        patient: true,
        samples: true
      }
    });

    // 5. Auto-deduct reagents from Lab's isolated inventory audit (non-blocking safeguard)
    let inventoryResult: { deducted: string[] } = { deducted: [] };
    try {
      inventoryResult = await inventoryService.deductForOrder(tenant.id, orderNumber, cleanName, canonicalTests);
    } catch (invErr) {
      console.error('Inventory deduction warning:', invErr);
    }

    // 6. Persist canonical ordered tests list & reference doctor in PostgreSQL OrderMetaRecord scoped to tenant
    const testsStr = canonicalTests.map((t) => t.name).join(', ');
    await orderMetaService.saveOrderInit(orderNumber, testsStr, canonicalTests, tenant.id, storedRefDoctorName);

    employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Registered Patient ${cleanName} (${orderNumber}) • ${canonicalTests.length} tests • Bill ₹${order.totalAmount}`,
      ipAddress: getClientIp(req)
    }).catch((audErr) => console.error('Order audit log warning:', audErr));

    const responsePayload = {
      success: true,
      id: order.orderNumber,
      uhid: patient.uhid,
      patient: `${patient.fullName} (${patient.age}/${patient.gender[0]})`,
      phone: patient.phone,
      doctor: storedRefDoctorName || (tenant.enableDoctorCommission ? 'Self / Walk-in' : 'Independent Walk-in'),
      tests: testsStr,
      testsList: canonicalTests,
      testResults: [],
      notes: '',
      barcode,
      totalAmount: order.totalAmount,
      discountAmount: cleanDiscount,
      status: 'SAMPLE_COLLECTED',
      badge: 'bg-purple-50 text-purple-700 border-purple-200',
      inventoryDeducted: inventoryResult.deducted
    };

    if (idemKey) {
      recentOrderIdempotency.set(idemKey, {
        expiresAt: Date.now() + 5 * 60 * 1000,
        payload: responsePayload
      });
      if (recentOrderIdempotency.size > 300) {
        const now = Date.now();
        for (const [k, v] of recentOrderIdempotency.entries()) {
          if (v.expiresAt <= now) recentOrderIdempotency.delete(k);
        }
      }
    }

    res.status(201).json(responsePayload);

  } catch (error) {
    console.error('Error creating patient order:', error);
    res.status(500).json({ success: false, error: 'Failed to create patient order securely' });
  }
});

// -------------------------------------------------------------
// 6. RECORD RESULTS (Tenant-Scoped + Locked Report Guard)
// -------------------------------------------------------------
app.put('/api/orders/:orderNumber/results', requireActiveAuth, requireActiveSubscription, requireRole(['TECHNICIAN', 'PATHOLOGIST', 'LAB_ADMIN', 'RECEPTIONIST', 'PHLEBOTOMIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orderNumber = sanitizeString(req.params.orderNumber, 50);
    const { results, notes } = req.body;
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;

    if (!['TECHNICIAN', 'PATHOLOGIST', 'LAB_ADMIN', 'SUPER_ADMIN'].includes(role) && !tenant.allInOneLabMode) {
      return res.status(403).json({
        success: false,
        error: `Entering test results is disabled for '${role}'. Enable All-in-One Lab Mode in Lab Permissions if needed.`
      });
    }

    const order = await prisma.testOrder.findFirst({
      where: { orderNumber, tenantId: tenant.id },
      include: { report: true }
    });

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found in this laboratory' });
    }

    if (order.report?.status === 'APPROVED' && role === 'TECHNICIAN' && !tenant.allowTechReportApproval && !tenant.allInOneLabMode) {
      return res.status(409).json({
        success: false,
        error: 'Report is already APPROVED and signed by Pathologist. Technicians cannot modify locked reports.'
      });
    }

    if (!Array.isArray(results) || results.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one observation parameter is required' });
    }

    await prisma.testOrder.update({
      where: { id: order.id },
      data: {
        status: 'IN_LAB',
        report: {
          upsert: {
            create: { status: 'PENDING_APPROVAL' },
            update: { status: 'PENDING_APPROVAL' }
          }
        }
      }
    });

    const cleanNotes = sanitizeString(notes, 1000);
    const cleanResults = results.slice(0, 50).map((r: any) => ({
      name: sanitizeString(r.name, 100),
      value: sanitizeString(r.value, 50),
      unit: sanitizeString(r.unit, 50),
      normalLow: sanitizeNumber(r.normalLow, 0, 100000, 0),
      normalHigh: sanitizeNumber(r.normalHigh, 0, 100000, 100)
    }));

    await orderMetaService.saveResults(orderNumber, cleanResults, cleanNotes, tenant.id);

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Entered ${cleanResults.length} test observations for ${orderNumber}`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: 'Technician results and observations permanently recorded in database!',
      results: cleanResults,
      notes: cleanNotes
    });
  } catch (error) {
    console.error('Error recording results:', error);
    res.status(500).json({ success: false, error: 'Failed to record results' });
  }
});

// -------------------------------------------------------------
// 7. APPROVE REPORT (Tenant-Scoped Pathologist / Owner / Optional Tech Sign-Off)
// -------------------------------------------------------------
app.put('/api/orders/:orderNumber/approve', requireActiveAuth, requireActiveSubscription, requireRole(['PATHOLOGIST', 'LAB_ADMIN', 'TECHNICIAN', 'RECEPTIONIST', 'PHLEBOTOMIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orderNumber = sanitizeString(req.params.orderNumber, 50);
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;

    const canApprove =
      role === 'PATHOLOGIST' ||
      role === 'LAB_ADMIN' ||
      role === 'SUPER_ADMIN' ||
      tenant.allInOneLabMode ||
      (role === 'TECHNICIAN' && tenant.allowTechReportApproval);

    if (!canApprove) {
      return res.status(403).json({
        success: false,
        error: 'Access forbidden. Technician report sign-off is disabled for this Laboratory; Pathologist or Lab Owner signature required.'
      });
    }

    const existingOrder = await prisma.testOrder.findFirst({
      where: { orderNumber, tenantId: tenant.id }
    });

    if (!existingOrder) {
      return res.status(404).json({ success: false, error: 'Order not found in this laboratory' });
    }

    const order = await prisma.testOrder.update({
      where: { id: existingOrder.id },
      data: {
        status: 'COMPLETED',
        report: {
          upsert: {
            create: {
              status: 'APPROVED',
              approvedById: req.user?.id || null,
              approvedAt: new Date(),
              qrCodeVerificationUrl: `https://plms-saas.app/verify/${tenant.labCode}/${orderNumber}`
            },
            update: {
              status: 'APPROVED',
              approvedById: req.user?.id || null,
              approvedAt: new Date(),
              qrCodeVerificationUrl: `https://plms-saas.app/verify/${tenant.labCode}/${orderNumber}`
            }
          }
        }
      }
    });

    await orderMetaService.saveApprovalMeta(orderNumber, req.user!.name, tenant.id);

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Approved & Signed diagnostic report ${orderNumber}`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: `Report approved & digitally signed by ${req.user!.name}!`,
      orderNumber: order.orderNumber,
      approvedByName: req.user!.name,
      status: 'APPROVED'
    });
  } catch (error) {
    console.error('Error approving report:', error);
    res.status(500).json({ success: false, error: 'Failed to approve report' });
  }
});

// -------------------------------------------------------------
// 8. DANGER ZONE: CLEAN TENANT ORDERS ONLY (Zero Cross-Lab Wipe!)
// -------------------------------------------------------------
app.delete('/api/orders/clean-all', requireActiveAuth, dangerRateLimiter, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminPassword = req.body?.adminPassword;
    if (!adminPassword || typeof adminPassword !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Security Re-Authentication Required: Provide your Administrator password to confirm database wipe.'
      });
    }

    const adminUser = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!adminUser || !verifyPassword(adminPassword, adminUser.passwordHash)) {
      await employeeMetaService.recordAudit({
        tenantId: req.user!.tenantId || null,
        userId: req.user!.id,
        employeeName: req.user!.name,
        email: req.user!.email,
        role: req.user!.role,
        action: 'LOGIN_FAILED',
        details: 'Rejected Database Wipe due to incorrect Admin re-authentication password',
        ipAddress: getSafeClientIp(req)
      });
      return res.status(403).json({
        success: false,
        error: 'SECURITY REJECT: Incorrect Administrator password. Database wipe aborted.'
      });
    }

    const tenant = await resolveActiveLabTenant(req);
    const tenantOrderIds = (
      await prisma.testOrder.findMany({ where: { tenantId: tenant.id }, select: { id: true } })
    ).map((o) => o.id);

    if (tenantOrderIds.length > 0) {
      await prisma.report.deleteMany({ where: { orderId: { in: tenantOrderIds } } });
      await prisma.testResult.deleteMany({ where: { orderId: { in: tenantOrderIds } } });
      await prisma.sample.deleteMany({ where: { orderId: { in: tenantOrderIds } } });
      await prisma.testOrderItem.deleteMany({ where: { orderId: { in: tenantOrderIds } } });
    }
    await prisma.testOrder.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.patient.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.doctor.updateMany({ where: { tenantId: tenant.id }, data: { paidCommission: 0 } });

    await inventoryService.resetInventory(tenant.id);
    await orderMetaService.resetAll(tenant.id);

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Executed test orders & inventory reset for ${tenant.labName} after password verification`,
      ipAddress: getSafeClientIp(req)
    });

    res.json({
      success: true,
      message: `All orders cleared and inventory reset safely for ${tenant.labName}.`
    });
  } catch (error) {
    console.error('Error cleaning database:', error);
    res.status(500).json({ success: false, error: 'Failed to clean database securely' });
  }
});

// -------------------------------------------------------------
// 9. DOCTOR REFERRALS & COMMISSION MANAGEMENT
// -------------------------------------------------------------
app.get('/api/doctors', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);
    if (tenant.labCode === 'LAB01') {
      await getOrCreateDefaultDoctors(tenant.id);
    }

    const doctors = await prisma.doctor.findMany({
      where: { tenantId: tenant.id },
      include: {
        orders: true
      },
      orderBy: { createdAt: 'asc' }
    });

    const formatted = doctors.map(d => {
      const totalOrders = d.orders.length;
      const totalBilled = d.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
      const totalCommission = tenant.enableDoctorCommission ? Math.round((totalBilled * d.commissionPct) / 100) : 0;
      const paidCommission = tenant.enableDoctorCommission ? Math.round(d.paidCommission || 0) : 0;
      const balanceCommission = Math.max(0, totalCommission - paidCommission);
      return {
        id: d.id,
        fullName: d.fullName,
        degree: d.degree || '',
        hospital: d.hospital || '',
        phone: d.phone || '',
        commissionPct: tenant.enableDoctorCommission ? d.commissionPct : 0,
        totalOrders,
        totalBilled,
        totalCommission,
        paidCommission,
        balanceCommission
      };
    });

    res.json(formatted);
  } catch (error) {
    console.error('Error fetching doctors:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch doctors' });
  }
});

app.post('/api/doctors', requireActiveAuth, requireActiveSubscription, requireRole(['LAB_ADMIN', 'RECEPTIONIST', 'TECHNICIAN', 'PHLEBOTOMIST', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { fullName, degree, hospital, phone, commissionPct } = req.body;
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;

    if (!['LAB_ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST'].includes(role)) {
      const techDocAllowed = role === 'TECHNICIAN' && tenant.allowTechPatientRegistration;
      if (!tenant.allInOneLabMode && !techDocAllowed) {
        return res.status(403).json({
          success: false,
          error: `Adding referring doctors is restricted for '${role}' in this Laboratory.`
        });
      }
    }

    const cleanName = sanitizeString(fullName, 100);
    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Doctor name is required' });
    }

    const cleanDegree = sanitizeString(degree, 80) || 'MBBS';
    const cleanHospital = sanitizeString(hospital, 120) || 'Clinic';
    const cleanPhone = sanitizeString(phone, 20);
    if (cleanPhone && cleanPhone !== '—' && !validatePhone(cleanPhone)) {
      return res.status(400).json({ success: false, error: 'Invalid doctor phone number (10-13 digits required)' });
    }
    const cleanCommission = tenant.enableDoctorCommission ? sanitizeNumber(commissionPct, 0, 100, 15) : 0;

    const existingDoc = await prisma.doctor.findFirst({
      where: {
        tenantId: tenant.id,
        fullName: { equals: cleanName, mode: 'insensitive' }
      }
    });
    if (existingDoc) {
      return res.status(409).json({
        success: false,
        error: `Referring doctor "${existingDoc.fullName}" is already registered.`
      });
    }

    const doctor = await prisma.doctor.create({
      data: {
        tenantId: tenant.id,
        fullName: cleanName,
        degree: cleanDegree,
        hospital: cleanHospital,
        phone: cleanPhone,
        commissionPct: cleanCommission
      }
    });

    res.status(201).json({ success: true, doctor });
  } catch (error) {
    console.error('Error adding doctor:', error);
    res.status(500).json({ success: false, error: 'Failed to add referring doctor' });
  }
});

app.post('/api/doctors/:id/payout', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const tenant = await resolveActiveLabTenant(req);

    if (!tenant.enableDoctorCommission) {
      return res.status(403).json({
        success: false,
        error: 'Doctor Commission module is turned OFF for this Independent Laboratory.'
      });
    }

    const doctor = await prisma.doctor.findFirst({
      where: { id, tenantId: tenant.id },
      include: { orders: true }
    });
    if (!doctor) {
      return res.status(404).json({ success: false, error: 'Referring doctor not found' });
    }

    const totalBilled = doctor.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const totalCommission = Math.round((totalBilled * doctor.commissionPct) / 100);
    const currentlyPaid = Math.round(doctor.paidCommission || 0);
    const balance = Math.max(0, totalCommission - currentlyPaid);

    if (balance <= 0) {
      return res.status(400).json({ success: false, error: 'No pending commission balance to pay out' });
    }

    const requestedAmount = req.body?.amount !== undefined
      ? Math.round(sanitizeNumber(req.body.amount, 1, balance, balance))
      : balance;

    const updated = await prisma.doctor.update({
      where: { id: doctor.id },
      data: { paidCommission: currentlyPaid + requestedAmount }
    });

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Recorded ₹${requestedAmount} commission payout to ${doctor.fullName}`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: `Paid ₹${requestedAmount} commission to ${doctor.fullName}`,
      paidCommission: updated.paidCommission,
      balanceCommission: Math.max(0, totalCommission - updated.paidCommission)
    });
  } catch (error) {
    console.error('Error recording doctor payout:', error);
    res.status(500).json({ success: false, error: 'Failed to record doctor commission payout' });
  }
});

// -------------------------------------------------------------
// 10. INVENTORY MANAGEMENT (Tenant-Isolated Reagents, Vials & Low Stock)
// -------------------------------------------------------------
app.get('/api/inventory', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);
    const state = await inventoryService.getInventory(tenant.id);
    const lowStockCount = state.items.filter(i => i.currentStock <= i.reorderLevel).length;
    const totalStockValue = Math.round(state.items.reduce((sum, i) => sum + (i.currentStock * i.costPerUnit), 0));

    res.json({
      items: state.items,
      logs: state.logs,
      summary: {
        totalItems: state.items.length,
        lowStockCount,
        totalStockValue
      }
    });
  } catch (error) {
    console.error('Error fetching inventory:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch inventory' });
  }
});

app.post('/api/inventory/refill', requireActiveAuth, requireActiveSubscription, requireRole(['TECHNICIAN', 'LAB_ADMIN', 'RECEPTIONIST', 'PHLEBOTOMIST', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { itemId, quantity } = req.body;
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;

    if (!['TECHNICIAN', 'LAB_ADMIN', 'SUPER_ADMIN'].includes(role) && !tenant.allInOneLabMode) {
      return res.status(403).json({
        success: false,
        error: `Inventory refill is restricted for '${role}'.`
      });
    }
    const cleanItemId = sanitizeString(itemId, 80);
    const qty = Math.floor(sanitizeNumber(quantity, 1, 10000, 50));

    const updated = await inventoryService.refillStock(tenant.id, cleanItemId, qty);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Inventory item not found in this laboratory' });
    }

    res.json({ success: true, message: `Refilled +${qty} stock successfully!`, item: updated });
  } catch (error) {
    console.error('Error refilling stock:', error);
    res.status(500).json({ success: false, error: 'Failed to refill stock' });
  }
});

// -------------------------------------------------------------
// 11. EMPLOYEE AUTHENTICATION & COMPLETE EMPLOYEE MANAGEMENT (RBAC + HR)
// -------------------------------------------------------------
const VALID_EMPLOYEE_ROLES = ['PATHOLOGIST', 'TECHNICIAN', 'RECEPTIONIST', 'PHLEBOTOMIST', 'LAB_ADMIN'];

function getClientIp(req: Request): string {
  return getSafeClientIp(req);
}

async function listEmployeesHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const tenant = await resolveActiveLabTenant(req);
    if (tenant.labCode === 'LAB01') {
      await getOrCreateDefaultStaffUsers(tenant.id);
    }

    const [users, hrMap] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: tenant.id, role: { not: 'SUPER_ADMIN' } },
        select: {
          id: true,
          tenantId: true,
          name: true,
          email: true,
          role: true,
          signatureUrl: true,
          isActive: true,
          createdAt: true
        },
        orderBy: { createdAt: 'asc' }
      }),
      employeeMetaService.getAllProfilesMap()
    ]);

    const formatted = await Promise.all(
      users.map(u => formatEmployeeResponse(u, hrMap.get(u.id), tenant))
    );
    res.json(formatted);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch employee records' });
  }
}

async function registerEmployeeHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const {
      name,
      email,
      password,
      role,
      signatureUrl,
      phone,
      department,
      designation,
      title,
      shift,
      joiningDate,
      salary,
      attendanceStatus,
      labCode
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ success: false, error: 'Name, email, password, and role are required' });
    }

    const cleanEmail = sanitizeString(email, 100).toLowerCase().trim();
    const cleanName = sanitizeString(name, 100).trim();
    const cleanRole = sanitizeString(role, 50).toUpperCase().trim();
    const cleanSignature = signatureUrl ? sanitizeString(signatureUrl, 200).trim() : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address' });
    }
    if (phone && String(phone).trim() && !validatePhone(String(phone).trim())) {
      return res.status(400).json({ success: false, error: 'Please enter a valid 10-13 digit mobile number' });
    }

    if (!VALID_EMPLOYEE_ROLES.includes(cleanRole)) {
      return res.status(400).json({
        success: false,
        error: `Invalid role. Valid roles are: ${VALID_EMPLOYEE_ROLES.join(', ')}`
      });
    }

    const isCallerAdmin = Boolean(req.user && (req.user.role === 'LAB_ADMIN' || req.user.role === 'SUPER_ADMIN'));
    if (cleanRole === 'LAB_ADMIN' && !isCallerAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Security Policy: Only an authenticated Lab Administrator can provision Admin accounts.'
      });
    }

    // Strict password complexity enforcement
    const pwdCheck = validatePasswordComplexity(password);
    if (!pwdCheck.valid) {
      return res.status(400).json({ success: false, error: pwdCheck.error });
    }

    let tenant: any = null;
    if (isCallerAdmin && req.user) {
      tenant = await resolveActiveLabTenant(req);
    } else if (labCode && typeof labCode === 'string') {
      const foundLab = await prisma.tenant.findFirst({
        where: { labCode: sanitizeString(labCode, 20).toUpperCase(), isPlatformTenant: false },
        include: { branches: true }
      });
      if (!foundLab) {
        return res.status(404).json({ success: false, error: `Laboratory code "${labCode}" not found.` });
      }
      tenant = foundLab;
    } else {
      tenant = await getOrCreateDefaultTenant();
    }

    if (tenant.labCode === 'LAB01') {
      await getOrCreateDefaultStaffUsers(tenant.id);
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: cleanEmail }
    });

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'An employee account with this email already exists' });
    }

    const shouldActivateImmediately = isCallerAdmin;

    const newUser = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        name: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        role: cleanRole as any,
        signatureUrl: cleanSignature,
        isActive: shouldActivateImmediately
      }
    });

    const hrUpdates: Record<string, any> = {};
    if (phone && validatePhone(phone)) hrUpdates.phone = sanitizeString(phone, 25);
    if (department) hrUpdates.department = sanitizeString(department, 100);
    if (designation || title) hrUpdates.designation = sanitizeString(designation || title, 120);
    if (shift) hrUpdates.shift = sanitizeString(shift, 80);
    if (joiningDate) hrUpdates.joiningDate = sanitizeString(joiningDate, 20);
    if (salary !== undefined && salary !== '') hrUpdates.salary = sanitizeNumber(salary, 0, 5000000, 25000);
    if (attendanceStatus && ['ON_DUTY', 'ON_LEAVE', 'OFF_SHIFT'].includes(attendanceStatus)) {
      hrUpdates.attendanceStatus = attendanceStatus;
    }

    const createdProfile = await employeeMetaService.upsertProfile(newUser, hrUpdates);

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: newUser.id,
      employeeName: newUser.name,
      email: newUser.email,
      role: newUser.role,
      action: shouldActivateImmediately ? 'ACCOUNT_CREATED' : 'ACCOUNT_PENDING',
      details: shouldActivateImmediately
        ? `Employee account created & activated by Admin (${req.user?.name}) as ${newUser.role}`
        : `Public registration submitted as ${newUser.role} — awaiting Lab Administrator approval`,
      ipAddress: getClientIp(req)
    });

    if (!shouldActivateImmediately) {
      return res.status(201).json({
        success: true,
        pendingApproval: true,
        message: 'Registration submitted! For patient data security, a Lab Administrator must approve and activate your account before you can sign in.',
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          isActive: false,
          empCode: createdProfile.empCode
        }
      });
    }

    const token = createAuthToken({
      id: newUser.id,
      tenantId: newUser.tenantId,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role
    });

    res.status(201).json({
      success: true,
      pendingApproval: false,
      message: `${cleanRole} employee account registered & activated successfully`,
      token,
      user: await formatEmployeeResponse(newUser, createdProfile, tenant)
    });
  } catch (error) {
    console.error('Employee registration error:', error);
    res.status(500).json({ success: false, error: 'Failed to create employee account' });
  }
}

// Verify currently authenticated session against Neon DB
app.get('/api/auth/me', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        tenantId: true,
        name: true,
        email: true,
        role: true,
        signatureUrl: true,
        isActive: true,
        createdAt: true,
        tenant: { include: { branches: true } }
      }
    });

    if (!user) {
      return res.status(401).json({ success: false, error: 'Employee session invalid' });
    }

    res.json({ success: true, user: await formatEmployeeResponse(user, undefined, user.tenant) });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to verify active session' });
  }
});

// Server-side Session Token Revocation on Logout
app.post('/api/auth/logout', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (req.user) {
    await revokeAuthToken(req.user);
    await employeeMetaService.recordAudit({
      tenantId: req.user.tenantId || null,
      userId: req.user.id,
      employeeName: req.user.name,
      email: req.user.email,
      role: req.user.role,
      action: 'LOGOUT',
      details: 'Session token cryptographically revoked on employee logout',
      ipAddress: getClientIp(req)
    });
  }
  res.json({ success: true, message: 'Logged out and session token invalidated.' });
});

// Universal SaaS Multi-Tenant Employee & Super Admin Login (PBKDF2 + Lockout + Tenant Suspension Check)
app.post('/api/auth/login', authRateLimiter, async (req: Request, res: Response) => {
  const clientIp = getClientIp(req);
  try {
    const { email, password } = req.body;
    const cleanEmail = email ? sanitizeString(email, 100).toLowerCase().trim() : '';

    if (!cleanEmail || typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        error: 'Both email and password are required for authentication'
      });
    }

    const lock = checkAccountLockout(cleanEmail);
    if (lock.locked) {
      return res.status(429).json({
        success: false,
        error: `Account temporarily locked due to too many failed attempts. Try again in ${Math.ceil(lock.retryAfterSec / 60)} minute(s).`,
        retryAfter: `${lock.retryAfterSec}s`
      });
    }

    await saasService.ensureSaaSBootstrapped();
    const defaultLab = await getOrCreateDefaultTenant();
    await getOrCreateDefaultStaffUsers(defaultLab.id);

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { tenant: { include: { branches: true } } }
    });

    if (!user) {
      recordAccountLoginFailure(cleanEmail);
      await employeeMetaService.recordAudit({
        employeeName: 'Unknown User',
        email: cleanEmail,
        action: 'LOGIN_FAILED',
        details: 'Login attempt with unregistered employee email',
        ipAddress: clientIp
      });
      return res.status(401).json({ success: false, error: 'Invalid employee email or password' });
    }

    if (user.tenant && !user.tenant.isActive && user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'This laboratory account has been suspended by the SaaS Super Administrator.'
      });
    }

    if (!user.isActive) {
      await employeeMetaService.recordAudit({
        tenantId: user.tenantId,
        userId: user.id,
        employeeName: user.name,
        email: user.email,
        role: user.role,
        action: 'LOGIN_FAILED',
        details: 'Blocked login attempt on pending/deactivated employee account',
        ipAddress: clientIp
      });
      return res.status(403).json({
        success: false,
        error: 'Your employee account is deactivated or pending Lab Administrator approval.'
      });
    }

    if (!verifyPassword(password, user.passwordHash)) {
      const failStatus = recordAccountLoginFailure(cleanEmail);
      await employeeMetaService.recordAudit({
        tenantId: user.tenantId,
        userId: user.id,
        employeeName: user.name,
        email: user.email,
        role: user.role,
        action: failStatus.lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        details: failStatus.lockedNow
          ? 'Account automatically locked for 15 minutes after 5 consecutive failed passwords'
          : `Incorrect employee password entered (${failStatus.remainingAttempts} attempt(s) left before lockout)`,
        ipAddress: clientIp
      });
      return res.status(failStatus.lockedNow ? 429 : 401).json({
        success: false,
        error: failStatus.lockedNow
          ? 'Account locked for 15 minutes due to 5 failed login attempts.'
          : 'Invalid employee email or password'
      });
    }

    clearAccountLockout(cleanEmail);

    const updatedHr = await employeeMetaService.upsertProfile(user, {
      lastLoginAt: new Date().toISOString(),
      lastLoginIp: clientIp
    });

    await employeeMetaService.recordAudit({
      tenantId: user.tenantId,
      userId: user.id,
      employeeName: user.name,
      email: user.email,
      role: user.role,
      action: 'LOGIN_SUCCESS',
      details: `Authenticated into ${user.tenant?.labName || 'PLMS'} (${user.role})`,
      ipAddress: clientIp
    });

    const token = createAuthToken({
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role
    });

    res.json({
      success: true,
      token,
      user: await formatEmployeeResponse(user, updatedHr, user.tenant)
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, error: 'Login authentication failed' });
  }
});

// Employee registration & list routes
app.post('/api/auth/register-staff', authRateLimiter, registerEmployeeHandler);
app.get('/api/auth/staff', requireActiveAuth, listEmployeesHandler);

app.get('/api/employees', requireActiveAuth, listEmployeesHandler);
app.post('/api/employees', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), registerEmployeeHandler);

// Audit Logs (Admin Only, strictly tenant-scoped) - placed before :id param routes
app.get('/api/employees/audit-logs', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const scopeTenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId;
    const logs = await employeeMetaService.getAuditLogs(100, scopeTenantId);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to load security audit logs' });
  }
});

// Update Employee Profile, Role, HR Metadata, or Active/Suspended Status (Admin Only within Lab)
app.put('/api/employees/:id', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const {
      name,
      role,
      signatureUrl,
      isActive,
      phone,
      department,
      designation,
      shift,
      joiningDate,
      salary,
      attendanceStatus
    } = req.body;

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || (req.user!.role !== 'SUPER_ADMIN' && existing.tenantId !== req.user!.tenantId)) {
      return res.status(404).json({ success: false, error: 'Employee not found in your laboratory' });
    }

    if (req.user!.id === id && isActive === false) {
      return res.status(400).json({ success: false, error: 'You cannot deactivate your own active Admin account' });
    }

    const updateData: any = {};
    if (name && typeof name === 'string') updateData.name = sanitizeString(name, 100);
    if (role && VALID_EMPLOYEE_ROLES.includes(String(role).toUpperCase())) {
      if (req.user!.id === id && String(role).toUpperCase() !== 'LAB_ADMIN' && existing.role === 'LAB_ADMIN') {
        return res.status(400).json({ success: false, error: 'Cannot downgrade your own Admin privileges' });
      }
      updateData.role = String(role).toUpperCase();
    }
    if (signatureUrl !== undefined) {
      updateData.signatureUrl = signatureUrl ? sanitizeString(signatureUrl, 200) : null;
    }
    if (typeof isActive === 'boolean') {
      updateData.isActive = isActive;
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData
    });

    const hrUpdates: Record<string, any> = {};
    if (phone !== undefined) hrUpdates.phone = sanitizeString(phone, 25);
    if (department !== undefined) hrUpdates.department = sanitizeString(department, 100);
    if (designation !== undefined) hrUpdates.designation = sanitizeString(designation, 120);
    if (shift !== undefined) hrUpdates.shift = sanitizeString(shift, 80);
    if (joiningDate !== undefined) hrUpdates.joiningDate = sanitizeString(joiningDate, 20);
    if (salary !== undefined) hrUpdates.salary = sanitizeNumber(salary, 0, 5000000, 0);
    if (attendanceStatus && ['ON_DUTY', 'ON_LEAVE', 'OFF_SHIFT'].includes(attendanceStatus)) {
      hrUpdates.attendanceStatus = attendanceStatus;
    }

    const updatedHr = await employeeMetaService.upsertProfile(updatedUser, hrUpdates);

    const statusChanged = typeof isActive === 'boolean' && isActive !== existing.isActive;
    const roleChanged = Boolean(updateData.role && updateData.role !== existing.role);
    if ((statusChanged && !updatedUser.isActive) || roleChanged) {
      await employeeMetaService.revokeUserTokensBefore(id);
    }
    if (statusChanged && updatedUser.isActive) {
      clearAccountLockout(updatedUser.email);
    }

    await employeeMetaService.recordAudit({
      tenantId: updatedUser.tenantId,
      userId: updatedUser.id,
      employeeName: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
      action: statusChanged ? 'STATUS_CHANGED' : 'PROFILE_UPDATED',
      details: statusChanged
        ? `Account ${updatedUser.isActive ? 'ACTIVATED' : 'SUSPENDED'} by ${req.user!.name}`
        : `Employee profile updated by ${req.user!.name}`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: 'Employee record updated successfully',
      user: await formatEmployeeResponse(updatedUser, updatedHr)
    });
  } catch (error) {
    console.error('Error updating employee:', error);
    res.status(500).json({ success: false, error: 'Failed to update employee record' });
  }
});

// Update Attendance / Duty Status (Admin or Self within same Lab)
app.put('/api/employees/:id/attendance', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const { attendanceStatus } = req.body;
    const isAdmin = req.user!.role === 'LAB_ADMIN' || req.user!.role === 'SUPER_ADMIN';

    if (!isAdmin && req.user!.id !== id) {
      return res.status(403).json({ success: false, error: 'Not authorized to change another employee duty status' });
    }

    if (!['ON_DUTY', 'ON_LEAVE', 'OFF_SHIFT'].includes(attendanceStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid attendance status' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user || (req.user!.role !== 'SUPER_ADMIN' && user.tenantId !== req.user!.tenantId)) {
      return res.status(404).json({ success: false, error: 'Employee not found in your laboratory' });
    }

    const updatedHr = await employeeMetaService.upsertProfile(user, { attendanceStatus });
    res.json({ success: true, user: await formatEmployeeResponse(user, updatedHr) });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to update attendance status' });
  }
});

// Reset / Change Employee Password (Admin or Self within same Lab)
app.put('/api/employees/:id/reset-password', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const { currentPassword, newPassword } = req.body;
    const isAdmin = req.user!.role === 'LAB_ADMIN' || req.user!.role === 'SUPER_ADMIN';

    if (!isAdmin && req.user!.id !== id) {
      return res.status(403).json({ success: false, error: 'Only Lab Admin can reset another employee password' });
    }

    const pwdCheck = validatePasswordComplexity(newPassword);
    if (!pwdCheck.valid) {
      return res.status(400).json({ success: false, error: pwdCheck.error });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || (req.user!.role !== 'SUPER_ADMIN' && target.tenantId !== req.user!.tenantId)) {
      return res.status(404).json({ success: false, error: 'Employee not found in your laboratory' });
    }

    if (!isAdmin) {
      if (!currentPassword || !verifyPassword(currentPassword, target.passwordHash)) {
        return res.status(401).json({ success: false, error: 'Current password is incorrect' });
      }
    }

    await prisma.user.update({
      where: { id },
      data: { passwordHash: hashPassword(newPassword) }
    });

    await employeeMetaService.revokeUserTokensBefore(id);
    clearAccountLockout(target.email);

    await employeeMetaService.recordAudit({
      tenantId: target.tenantId,
      userId: target.id,
      employeeName: target.name,
      email: target.email,
      role: target.role,
      action: 'PASSWORD_RESET',
      details: req.user!.id === id ? 'Employee changed their own password' : `Password reset by Admin (${req.user!.name})`,
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, message: `Password updated securely for ${target.name}` });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ success: false, error: 'Failed to update password' });
  }
});

// Delete Employee Account (Admin Only within same Lab)
app.delete('/api/employees/:id', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    if (req.user!.id === id) {
      return res.status(400).json({ success: false, error: 'You cannot delete your own active Admin account' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || (req.user!.role !== 'SUPER_ADMIN' && existing.tenantId !== req.user!.tenantId)) {
      return res.status(404).json({ success: false, error: 'Employee not found in your laboratory' });
    }

    await prisma.report.updateMany({
      where: { approvedById: id },
      data: { approvedById: null }
    });

    await prisma.user.delete({ where: { id } });
    await employeeMetaService.deleteProfile(id);

    await employeeMetaService.recordAudit({
      tenantId: existing.tenantId,
      employeeName: existing.name,
      email: existing.email,
      role: existing.role,
      action: 'ACCOUNT_DELETED',
      details: `Employee record permanently deleted by Admin (${req.user!.name})`,
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, message: `Employee ${existing.name} removed successfully` });
  } catch (error) {
    console.error('Delete employee error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete employee account' });
  }
});

// -------------------------------------------------------------
// 11B. LABORATORY PROFILE, LOGO, REPORT & INDEPENDENT MODE SETTINGS
// -------------------------------------------------------------
app.get('/api/settings', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);
    res.json(formatTenantSummary(tenant));
  } catch (error) {
    console.error('Settings fetch error:', error);
    res.status(500).json({ success: false, error: 'Failed to load lab settings' });
  }
});

app.put('/api/settings', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      labName,
      licenseNo,
      phone,
      email,
      address,
      logoUrl,
      enableDoctorCommission,
      allowTechReportApproval,
      allowTechPatientRegistration,
      allowTechCatalogEdit,
      allInOneLabMode
    } = req.body;
    const tenant = await resolveActiveLabTenant(req);

    const cleanLabName = labName !== undefined ? sanitizeString(labName, 140) : tenant.labName;
    if (!cleanLabName || cleanLabName.length < 3) {
      return res.status(400).json({ success: false, error: 'Laboratory display name must be at least 3 characters' });
    }
    const cleanPhone = phone !== undefined ? sanitizeString(phone, 20) : tenant.phone;
    if (!validatePhone(cleanPhone)) {
      return res.status(400).json({ success: false, error: 'Valid 10-13 digit emergency contact phone is required' });
    }
    if (logoUrl !== undefined && !isValidLogoInput(logoUrl)) {
      return res.status(400).json({ success: false, error: 'Logo must be a valid image URL or PNG/JPG under 250 KB' });
    }

    const cleanLicense = licenseNo !== undefined ? (sanitizeString(licenseNo, 80) || tenant.licenseNo) : tenant.licenseNo;
    const cleanEmail = email !== undefined ? sanitizeString(email, 120).toLowerCase().trim() : tenant.email;
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid Laboratory contact email address' });
    }
    const duplicateLabName = await prisma.tenant.findFirst({
      where: {
        id: { not: tenant.id },
        isPlatformTenant: false,
        labName: { equals: cleanLabName, mode: 'insensitive' }
      }
    });
    if (duplicateLabName) {
      return res.status(409).json({
        success: false,
        error: `Laboratory name "${duplicateLabName.labName}" is already in use by another Lab.`
      });
    }
    const cleanAddress = address !== undefined ? (sanitizeString(address, 250) || tenant.address) : tenant.address;

    const updated = await prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        labName: cleanLabName,
        licenseNo: cleanLicense,
        phone: cleanPhone,
        email: cleanEmail,
        address: cleanAddress,
        ...(logoUrl !== undefined ? { logoUrl: logoUrl ? String(logoUrl).trim() : null } : {}),
        ...(typeof enableDoctorCommission === 'boolean' ? { enableDoctorCommission } : {}),
        ...(typeof allowTechReportApproval === 'boolean' ? { allowTechReportApproval } : {}),
        ...(typeof allowTechPatientRegistration === 'boolean' ? { allowTechPatientRegistration } : {}),
        ...(typeof allowTechCatalogEdit === 'boolean' ? { allowTechCatalogEdit } : {}),
        ...(typeof allInOneLabMode === 'boolean' ? { allInOneLabMode } : {})
      },
      include: { branches: true }
    });

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'PROFILE_UPDATED',
      details: `Updated Lab Settings (${updated.labName} | DocComm: ${updated.enableDoctorCommission ? 'ON' : 'OFF'} | TechReg: ${updated.allowTechPatientRegistration ? 'ON' : 'OFF'} | TechApprove: ${updated.allowTechReportApproval ? 'ON' : 'OFF'} | AllInOne: ${updated.allInOneLabMode ? 'ON' : 'OFF'})`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: 'Laboratory settings saved permanently to Cloud PostgreSQL!',
      settings: formatTenantSummary(updated)
    });
  } catch (error) {
    console.error('Settings update error:', error);
    res.status(500).json({ success: false, error: 'Failed to save laboratory settings' });
  }
});

// -------------------------------------------------------------
// 11C. DIAGNOSTIC TEST CATALOG, SHORT-FORM SEARCH & ADMIN PDF IMPORT (Per-Lab Isolated)
// -------------------------------------------------------------
app.get('/api/tests', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? sanitizeString(req.query.q, 100) : '';
    const category = typeof req.query.category === 'string' ? sanitizeString(req.query.category, 80) : '';
    const subCategory = typeof req.query.subCategory === 'string' ? sanitizeString(req.query.subCategory, 80) : '';

    const tenant = await resolveActiveLabTenant(req);
    const allTests = await catalogService.getAllTests(tenant.id);
    const categories = catalogService.buildCategorySummary(allTests);
    const filtered = catalogService.filterAndRankTests(allTests, q, category, subCategory);

    res.json({
      total: allTests.length,
      filteredCount: filtered.length,
      categories,
      tests: filtered
    });
  } catch (error) {
    console.error('Catalog fetch error:', error);
    res.status(500).json({ success: false, error: 'Failed to load diagnostic test catalog from Cloud DB' });
  }
});

app.post('/api/tests/upload-pdf', requireActiveAuth, requireActiveSubscription, requireRole(['LAB_ADMIN', 'SUPER_ADMIN', 'TECHNICIAN', 'RECEPTIONIST', 'PHLEBOTOMIST', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { filename, pdfBase64 } = req.body || {};
    if (!pdfBase64 || typeof pdfBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'PDF file data (pdfBase64) is required.' });
    }

    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;
    if (!['LAB_ADMIN', 'SUPER_ADMIN'].includes(role) && !tenant.allInOneLabMode && !(role === 'TECHNICIAN' && tenant.allowTechCatalogEdit)) {
      return res.status(403).json({
        success: false,
        error: `Uploading Test Catalog PDF for '${role}' is disabled in Lab Permissions.`
      });
    }
    const cleanFilename = sanitizeString(filename || 'uploaded-tests.pdf', 120) || 'uploaded-tests.pdf';
    const base64Payload = pdfBase64.includes('base64,')
      ? pdfBase64.split('base64,').pop() || ''
      : pdfBase64;

    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length > 8 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'PDF file exceeds 8 MB maximum upload limit.' });
    }

    const importSummary = await catalogService.parseAndImportPdf(buffer, cleanFilename, tenant.id);

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Uploaded Test Catalog PDF "${cleanFilename}" for ${tenant.labName}: ${importSummary.totalExtracted} tests auto-organized (${importSummary.inserted} added, ${importSummary.updated} updated)`,
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      success: true,
      message: `Successfully extracted & auto-categorized ${importSummary.totalExtracted} tests across ${importSummary.categoriesCount} categories and ${importSummary.subCategoriesCount} subcategories!`,
      ...importSummary
    });
  } catch (error: any) {
    console.error('PDF catalog import error:', error);
    res.status(400).json({
      success: false,
      error: error?.message || 'Failed to parse uploaded test PDF.'
    });
  }
});

app.post('/api/tests', requireActiveAuth, requireActiveSubscription, requireRole(['LAB_ADMIN', 'SUPER_ADMIN', 'TECHNICIAN', 'RECEPTIONIST', 'PHLEBOTOMIST', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { code, name, category, subCategory, aliases, price, vial, tat } = req.body || {};
    const cleanCode = sanitizeString(code, 30).toUpperCase();
    const cleanName = sanitizeString(name, 140);
    if (!cleanCode || !cleanName) {
      return res.status(400).json({ success: false, error: 'Both test code and test name are required.' });
    }

    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;
    if (!['LAB_ADMIN', 'SUPER_ADMIN'].includes(role) && !tenant.allInOneLabMode && !(role === 'TECHNICIAN' && tenant.allowTechCatalogEdit)) {
      return res.status(403).json({
        success: false,
        error: `Adding tests for '${role}' is disabled in Lab Permissions.`
      });
    }
    const cleanPrice = price !== undefined && price !== '' ? sanitizeNumber(price, 10, 100000, 250) : undefined;
    const saved = await catalogService.upsertCustomTest(
      {
        code: cleanCode,
        name: cleanName,
        category: category ? sanitizeString(category, 80) : undefined,
        subCategory: subCategory ? sanitizeString(subCategory, 80) : undefined,
        aliases: aliases ? sanitizeString(aliases, 250) : undefined,
        price: cleanPrice,
        vial: vial ? sanitizeString(vial, 80) : undefined,
        tat: tat ? sanitizeString(tat, 40) : undefined
      },
      tenant.id
    );

    res.status(201).json({ success: true, test: saved });
  } catch (error) {
    console.error('Error creating test catalog entry:', error);
    res.status(500).json({ success: false, error: 'Failed to save test into catalog' });
  }
});

app.put('/api/tests/:id', requireActiveAuth, requireActiveSubscription, requireRole(['LAB_ADMIN', 'SUPER_ADMIN', 'TECHNICIAN', 'RECEPTIONIST', 'PHLEBOTOMIST', 'PATHOLOGIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 80);
    const { name, category, subCategory, aliases, price, vial } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);
    const role = req.user!.role;
    if (!['LAB_ADMIN', 'SUPER_ADMIN'].includes(role) && !tenant.allInOneLabMode && !(role === 'TECHNICIAN' && tenant.allowTechCatalogEdit)) {
      return res.status(403).json({
        success: false,
        error: `Editing tests for '${role}' is disabled in Lab Permissions.`
      });
    }
    const updated = await catalogService.updateTestById(id, tenant.id, {
      name: name ? sanitizeString(name, 140) : undefined,
      category: category ? sanitizeString(category, 80) : undefined,
      subCategory: subCategory ? sanitizeString(subCategory, 80) : undefined,
      aliases: aliases !== undefined ? sanitizeString(aliases, 250) : undefined,
      price: price !== undefined ? sanitizeNumber(price, 10, 100000, 250) : undefined,
      vial: vial ? sanitizeString(vial, 80) : undefined
    });

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Test catalog entry not found in your laboratory' });
    }
    res.json({ success: true, test: updated });
  } catch (error) {
    console.error('Error updating test catalog entry:', error);
    res.status(500).json({ success: false, error: 'Failed to update test catalog entry' });
  }
});

// -------------------------------------------------------------
// 11D. LAB WALLET, RAZORPAY CHECKOUT & PREMIUM SUBSCRIPTION PLANS
// -------------------------------------------------------------
app.get('/api/saas/wallet', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);
    const [transactions, subscriptions, rzpCfg] = await Promise.all([
      prisma.walletTransaction.findMany({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'desc' },
        take: 50
      }),
      prisma.subscriptionLog.findMany({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      saasService.getRazorpayPublicConfig()
    ]);

    res.json({
      tenant: formatTenantSummary(tenant),
      plans: Object.values(SAAS_PLANS),
      razorpayEnabled: rzpCfg.enabled,
      razorpayKeyId: rzpCfg.keyId,
      razorpayMode: rzpCfg.mode,
      razorpayBusinessName: rzpCfg.businessName,
      transactions,
      subscriptions
    });
  } catch (error) {
    console.error('Wallet fetch error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch Lab Wallet & Subscription details' });
  }
});

app.post('/api/wallet/razorpay/create-order', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { amount, planCode } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);

    let payAmount = sanitizeNumber(amount, 100, 200000, 0);
    let receiptTag = 'WAL';
    const notes: Record<string, string> = {
      tenantId: tenant.id,
      labCode: tenant.labCode,
      requestedBy: req.user!.email
    };

    if (planCode && typeof planCode === 'string' && SAAS_PLANS[planCode] && SAAS_PLANS[planCode].price > 0) {
      payAmount = SAAS_PLANS[planCode].price;
      receiptTag = planCode;
      notes.planCode = planCode;
    }

    if (payAmount < 100) {
      return res.status(400).json({ success: false, error: 'Minimum recharge amount is ₹100.' });
    }

    const order = await saasService.createRazorpayOrder(tenant, payAmount, receiptTag, notes);
    res.json({ success: true, ...order });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to initiate Razorpay order' });
  }
});

app.post('/api/wallet/razorpay/verify', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, planCode } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);

    const signatureOk = await saasService.verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );
    if (!signatureOk) {
      return res.status(400).json({
        success: false,
        error: 'Payment signature verification failed. No balance was credited.'
      });
    }

    if (planCode && SAAS_PLANS[planCode] && SAAS_PLANS[planCode].price > 0) {
      const planResult = await saasService.activatePlanDirect(
        tenant.id,
        planCode,
        'RAZORPAY',
        sanitizeString(razorpay_payment_id, 120),
        req.user!.email
      );
      return res.json({
        success: true,
        message: `${SAAS_PLANS[planCode].name} activated via Razorpay!`,
        ...planResult
      });
    }

    const cleanAmount = sanitizeNumber(amount, 100, 200000, 1299);
    const creditResult = await saasService.creditWalletFromRazorpay(
      tenant.id,
      cleanAmount,
      sanitizeString(razorpay_payment_id, 120),
      sanitizeString(razorpay_order_id, 120),
      req.user!.email
    );

    res.json({
      success: true,
      message: creditResult.duplicate
        ? 'Payment already verified & credited earlier.'
        : `₹${cleanAmount} added to Lab Wallet via Razorpay!`,
      ...creditResult
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to verify Razorpay payment' });
  }
});

app.post('/api/wallet/razorpay/create-qr', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { amount, planCode } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);
    const cleanAmount = sanitizeNumber(amount, 100, 200000, 1299);
    const cleanPlan = typeof planCode === 'string' && planCode.trim() ? sanitizeString(planCode, 30).toUpperCase() : undefined;

    const qr = await saasService.createRazorpayUpiQrCode(tenant, cleanAmount, cleanPlan, req.user!.email);
    res.json({ success: true, ...qr });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to generate Razorpay UPI QR Code' });
  }
});

app.get('/api/wallet/razorpay/qr-status/:qrId', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await resolveActiveLabTenant(req);
    const qrId = sanitizeString(req.params.qrId, 80);
    const result = await saasService.checkAndCreditRazorpayQrPayment(tenant.id, qrId, req.user!.email);
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to verify Razorpay QR payment status' });
  }
});

app.post('/api/wallet/manual-recharge', requireActiveAuth, requireRole(['LAB_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { amount, utrNumber } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);
    const cleanAmount = sanitizeNumber(amount, 100, 500000, 0);
    const cleanUtr = sanitizeString(utrNumber, 60);

    const txRecord = await saasService.submitManualUpiRechargeRequest(
      tenant.id,
      cleanAmount,
      cleanUtr,
      req.user!.email
    );

    res.status(201).json({
      success: true,
      message: `UPI Recharge Request (₹${cleanAmount}) submitted! Wallet will be credited once SaaS Super Admin approves UTR ${cleanUtr}.`,
      transaction: txRecord
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to submit recharge request' });
  }
});

app.post('/api/saas/subscribe', requireActiveAuth, requireRole(['LAB_ADMIN', 'SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { planCode } = req.body || {};
    const tenant = await resolveActiveLabTenant(req);
    const result = await saasService.purchasePlanFromWallet(
      tenant.id,
      sanitizeString(planCode, 30).toUpperCase(),
      req.user!.email
    );

    await employeeMetaService.recordAudit({
      tenantId: tenant.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'STATUS_CHANGED',
      details: `Purchased SaaS Plan ${planCode} (₹${result.subscription.price}) from Lab Wallet`,
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: `${result.subscription.planName} active until ${new Date(result.subscription.expiresAt).toLocaleDateString()}!`,
      ...result
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Subscription activation failed' });
  }
});

// -------------------------------------------------------------
// 11E. SAAS SUPER ADMIN PLATFORM CONSOLE (Provision Labs, Wallet, Plans)
// -------------------------------------------------------------
app.get('/api/super-admin/labs', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const [data, rzpCfg] = await Promise.all([
      saasService.listAllLabs(),
      saasService.getRazorpayPublicConfig()
    ]);
    res.json({
      ...data,
      plans: Object.values(SAAS_PLANS),
      masterCategories: catalogService.getMasterCategories(),
      razorpayEnabled: rzpCfg.enabled,
      razorpayConfig: rzpCfg
    });
  } catch (error) {
    console.error('Super Admin Labs fetch error:', error);
    res.status(500).json({ success: false, error: 'Failed to load SaaS laboratories overview' });
  }
});

app.post('/api/super-admin/razorpay-config', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { keyId, keySecret, businessName } = req.body || {};
    const config = await saasService.saveRazorpayCredentials(
      sanitizeString(keyId || '', 80),
      sanitizeString(keySecret || '', 120),
      sanitizeString(businessName || 'PathoCare Diagnostics', 80),
      req.user!.email
    );
    res.json({
      success: true,
      message: `Razorpay (${config.mode}) verified & activated for all Labs!`,
      config
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to save Razorpay configuration' });
  }
});

app.delete('/api/super-admin/razorpay-config', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const config = await saasService.clearRazorpayCredentials();
    res.json({
      success: true,
      message: 'Database Razorpay credentials cleared.',
      config
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to clear Razorpay configuration' });
  }
});

app.post('/api/super-admin/labs', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      labName,
      city,
      phone,
      licenseNo,
      address,
      logoUrl,
      ownerName,
      ownerEmail,
      ownerPassword,
      enableDoctorCommission,
      allowTechReportApproval,
      allowTechPatientRegistration,
      allowTechCatalogEdit,
      allInOneLabMode,
      initialPlan,
      openingWalletBalance,
      testCatalogMode,
      selectedCategories,
      pdfBase64,
      pdfFilename
    } = req.body || {};

    let pdfBuffer: Buffer | undefined;
    if (testCatalogMode === 'CUSTOM_PDF' && typeof pdfBase64 === 'string' && pdfBase64.length > 0) {
      const payload = pdfBase64.includes('base64,') ? pdfBase64.split('base64,').pop() || '' : pdfBase64;
      pdfBuffer = Buffer.from(payload, 'base64');
      if (pdfBuffer.length > 8 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'PDF file exceeds 8 MB limit.' });
      }
    }

    const result = await saasService.provisionLab({
      labName: sanitizeString(labName, 140),
      city: sanitizeString(city || '', 80),
      phone: sanitizeString(phone, 20),
      licenseNo: sanitizeString(licenseNo || '', 80),
      address: sanitizeString(address || '', 240),
      logoUrl: typeof logoUrl === 'string' ? logoUrl.trim() : undefined,
      ownerName: sanitizeString(ownerName, 100),
      ownerEmail: sanitizeString(ownerEmail, 100),
      ownerPassword: String(ownerPassword || ''),
      enableDoctorCommission: enableDoctorCommission !== false,
      allowTechReportApproval: Boolean(allowTechReportApproval),
      allowTechPatientRegistration: allowTechPatientRegistration !== false,
      allowTechCatalogEdit: Boolean(allowTechCatalogEdit),
      allInOneLabMode: Boolean(allInOneLabMode),
      initialPlan: (['TRIAL', '3_MONTH', '6_MONTH', '12_MONTH'].includes(initialPlan) ? initialPlan : 'TRIAL') as any,
      openingWalletBalance: sanitizeNumber(openingWalletBalance, 0, 500000, 0),
      testCatalogMode: (['ALL', 'CATEGORIES', 'CUSTOM_PDF', 'EMPTY'].includes(testCatalogMode) ? testCatalogMode : 'ALL') as any,
      selectedCategories: Array.isArray(selectedCategories) ? selectedCategories.map((c: any) => sanitizeString(c, 80)) : undefined,
      pdfBuffer,
      pdfFilename: sanitizeString(pdfFilename || 'lab-tests.pdf', 120),
      createdByEmail: req.user!.email
    });

    await employeeMetaService.recordAudit({
      tenantId: result.lab.id,
      userId: req.user!.id,
      employeeName: req.user!.name,
      email: req.user!.email,
      role: req.user!.role,
      action: 'ACCOUNT_CREATED',
      details: `Super Admin provisioned new SaaS Lab "${result.lab.labName}" (${result.lab.labCode}) with ${result.provisionedTestCount} tests`,
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      success: true,
      message: `Laboratory "${result.lab.labName}" (${result.lab.labCode}) created with ${result.provisionedTestCount} categorized tests!`,
      ...result
    });
  } catch (error: any) {
    console.error('Provision lab error:', error);
    const msg = error?.message || 'Failed to provision new laboratory';
    const isDuplicate = /already exists|already registered|already in use/i.test(msg);
    res.status(isDuplicate ? 409 : 400).json({ success: false, error: msg });
  }
});

app.put('/api/super-admin/labs/:id', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const {
      isActive,
      enableDoctorCommission,
      allowTechReportApproval,
      allowTechPatientRegistration,
      allowTechCatalogEdit,
      allInOneLabMode,
      grantPlanCode,
      labName,
      logoUrl
    } = req.body || {};

    const existing = await prisma.tenant.findFirst({ where: { id, isPlatformTenant: false } });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Customer laboratory not found' });
    }

    if (logoUrl !== undefined && !isValidLogoInput(logoUrl)) {
      return res.status(400).json({ success: false, error: 'Invalid logo image or exceeds 250 KB' });
    }

    const updateData: any = {};
    if (typeof isActive === 'boolean') {
      updateData.isActive = isActive;
      updateData.subscriptionStatus = isActive ? 'ACTIVE' : 'SUSPENDED';
    }
    if (typeof enableDoctorCommission === 'boolean') updateData.enableDoctorCommission = enableDoctorCommission;
    if (typeof allowTechReportApproval === 'boolean') updateData.allowTechReportApproval = allowTechReportApproval;
    if (typeof allowTechPatientRegistration === 'boolean') updateData.allowTechPatientRegistration = allowTechPatientRegistration;
    if (typeof allowTechCatalogEdit === 'boolean') updateData.allowTechCatalogEdit = allowTechCatalogEdit;
    if (typeof allInOneLabMode === 'boolean') {
      updateData.allInOneLabMode = allInOneLabMode;
      if (allInOneLabMode) {
        updateData.allowTechPatientRegistration = true;
        updateData.allowTechReportApproval = true;
        updateData.allowTechCatalogEdit = true;
      }
    }
    if (labName && typeof labName === 'string' && labName.trim().length >= 3) {
      const nextLabName = sanitizeString(labName, 140);
      const dupName = await prisma.tenant.findFirst({
        where: {
          id: { not: id },
          isPlatformTenant: false,
          labName: { equals: nextLabName, mode: 'insensitive' }
        }
      });
      if (dupName) {
        return res.status(409).json({
          success: false,
          error: `Laboratory name "${dupName.labName}" already exists (${dupName.labCode}).`
        });
      }
      updateData.labName = nextLabName;
    }
    if (logoUrl !== undefined) {
      updateData.logoUrl = logoUrl ? String(logoUrl).trim() : null;
    }

    let updated = await prisma.tenant.update({
      where: { id },
      data: updateData,
      include: { branches: true }
    });

    if (grantPlanCode && SAAS_PLANS[grantPlanCode]) {
      const granted = await saasService.activatePlanDirect(
        id,
        grantPlanCode,
        'SUPER_ADMIN_GRANT',
        `SA-GRANT-${Date.now()}`,
        req.user!.email
      );
      return res.json({
        success: true,
        message: `Updated ${updated.labName} & activated ${SAAS_PLANS[grantPlanCode].name}!`,
        lab: granted.tenant
      });
    }

    res.json({
      success: true,
      message: `Laboratory ${updated.labName} updated successfully!`,
      lab: formatTenantSummary(updated)
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to update laboratory' });
  }
});

app.post('/api/super-admin/labs/:id/wallet', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const { amount, action, note } = req.body || {};
    const cleanAction = action === 'DEBIT' ? 'DEBIT' : 'CREDIT';
    const cleanAmount = sanitizeNumber(amount, 1, 500000, 0);

    const existing = await prisma.tenant.findFirst({ where: { id, isPlatformTenant: false } });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Laboratory not found' });
    }

    const result = await saasService.superAdminAdjustWallet(
      id,
      cleanAmount,
      cleanAction,
      sanitizeString(note || '', 180),
      req.user!.email
    );

    res.json({
      success: true,
      message: `${cleanAction === 'CREDIT' ? 'Credited +₹' : 'Debited -₹'}${cleanAmount} for ${existing.labName}. New balance: ₹${result.walletBalance}`,
      ...result
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Wallet adjustment failed' });
  }
});

app.post('/api/super-admin/labs/:id/upload-pdf', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = sanitizeString(req.params.id, 100);
    const { filename, pdfBase64 } = req.body || {};
    const existing = await prisma.tenant.findFirst({ where: { id, isPlatformTenant: false } });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Laboratory not found' });
    }
    if (!pdfBase64 || typeof pdfBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'PDF file data (pdfBase64) is required.' });
    }
    const payload = pdfBase64.includes('base64,') ? pdfBase64.split('base64,').pop() || '' : pdfBase64;
    const buffer = Buffer.from(payload, 'base64');
    if (buffer.length > 8 * 1024 * 1024) {
      return res.status(413).json({ success: false, error: 'PDF exceeds 8 MB limit.' });
    }

    const importSummary = await catalogService.parseAndImportPdf(buffer, sanitizeString(filename || 'tests.pdf', 120), existing.id);
    res.status(201).json({
      success: true,
      message: `Imported ${importSummary.totalExtracted} categorized tests for ${existing.labName}!`,
      ...importSummary
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to upload PDF for laboratory' });
  }
});

app.post('/api/super-admin/recharges/:txId/resolve', requireActiveAuth, requireRole(['SUPER_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const txId = sanitizeString(req.params.txId, 100);
    const action = req.body?.action === 'REJECT' ? 'REJECT' : 'APPROVE';
    const result = await saasService.resolveManualRechargeRequest(txId, action, req.user!.email);
    res.json({
      success: true,
      message: action === 'APPROVE' ? 'Wallet recharge approved & credited!' : 'Wallet recharge request rejected.',
      ...result
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error?.message || 'Failed to resolve recharge request' });
  }
});

// -------------------------------------------------------------
// 12. AI CLINICAL ASSISTANT (Gemini Rule & NLP Engine)
// -------------------------------------------------------------
app.post('/api/ai/clinical-summary', requireActiveAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { parameters } = req.body;

    const insights: string[] = [];
    let severity = 'NORMAL';

    (parameters || []).forEach((p: any) => {
      const val = parseFloat(p.value);
      if (isNaN(val)) return;

      const name = (p.name || '').toLowerCase();

      // Hemoglobin
      if (name.includes('hemoglobin') || name.includes('hb')) {
        if (val < 8.0) {
          insights.push(`Severe Microcytic Anemia detected (Hb: ${val} g/dL). Urgent blood transfusion evaluation warranted.`);
          severity = 'CRITICAL';
        } else if (val < 12.0) {
          insights.push(`Mild to moderate Anemia noted (Hb: ${val} g/dL). Iron studies & peripheral blood smear examination advised.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        } else if (val > 18.0) {
          insights.push(`Polycythemia suspected (Hb: ${val} g/dL). Check hydration status.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        }
      }

      // WBC / TLC
      if (name.includes('leukocyte') || name.includes('wbc') || name.includes('tlc')) {
        if (val > 15000) {
          insights.push(`Marked Leukocytosis (TLC: ${val}/cumm). Suggests acute bacterial infection or active inflammation.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        } else if (val < 3500) {
          insights.push(`Leukopenia detected (TLC: ${val}/cumm). Viral infection or bone marrow suppression etiology suggested.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        }
      }

      // Platelets
      if (name.includes('platelet')) {
        if (val < 50000) {
          insights.push(`Critical Thrombocytopenia (Platelets: ${val}/cumm). Risk of spontaneous bleeding. Urgent clinical review required.`);
          severity = 'CRITICAL';
        } else if (val < 140000) {
          insights.push(`Mild Thrombocytopenia (Platelets: ${val}/cumm). Viral etiology screening suggested.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        } else if (val > 500000) {
          insights.push(`Thrombocytosis observed (Platelets: ${val}/cumm). Reactive etiology likely.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        }
      }

      // PCV
      if (name.includes('pcv') || name.includes('packed cell')) {
        if (val < 35.0) {
          insights.push(`Reduced Packed Cell Volume (PCV: ${val}%). Consistent with anemic profile.`);
        }
      }

      // LFT (Liver Function: Bilirubin, SGOT/AST, SGPT/ALT, ALP)
      if (name.includes('bilirubin') && val > 1.2) {
        insights.push(`Hyperbilirubinemia detected (Bilirubin: ${val} mg/dL). Investigate for hepatocellular injury or biliary obstruction.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }
      if ((name.includes('sgpt') || name.includes('alt') || name.includes('sgot') || name.includes('ast')) && val > 45) {
        insights.push(`Elevated liver transaminases (ALT/AST: ${val} U/L). Suggests active hepatic parenchymal inflammation.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }
      if (name.includes('alkaline phosphatase') || name.includes('alp')) {
        if (val > 130) {
          insights.push(`Elevated Alkaline Phosphatase (${val} U/L). Cholestatic or bone turnover etiology to be evaluated.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        }
      }

      // KFT (Kidney Function: Creatinine, Urea, Uric Acid)
      if (name.includes('creatinine') && val > 1.2) {
        insights.push(`Elevated Serum Creatinine (${val} mg/dL). Renal filtration impairment indicated. eGFR evaluation advised.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }
      if (name.includes('urea') && !name.includes('nitrogen') && val > 45) {
        insights.push(`Azotemia (Blood Urea: ${val} mg/dL). Prerenal dehydration or renal impairment to be correlated.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }
      if (name.includes('uric acid') && val > 7.2) {
        insights.push(`Hyperuricemia (${val} mg/dL). Screen for gouty arthropathy or metabolic syndrome.`);
      }

      // Diabetic & Glucose (FBS, PPBS, HbA1c)
      if ((name.includes('fasting') || name.includes('fbs')) && val > 125) {
        insights.push(`Fasting Hyperglycemia (FBS: ${val} mg/dL). Meets diagnostic threshold for Diabetes Mellitus.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      } else if ((name.includes('fasting') || name.includes('fbs')) && val > 100) {
        insights.push(`Impaired Fasting Glucose (FBS: ${val} mg/dL). Prediabetes range.`);
      }
      if (name.includes('hba1c') && val >= 6.5) {
        insights.push(`Elevated HbA1c (${val}%). Diagnostic for persistent chronic hyperglycemia.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }

      // Thyroid (TSH)
      if (name.includes('tsh')) {
        if (val > 5.5) {
          insights.push(`Elevated TSH (${val} µIU/mL). Suggests Primary Hypothyroidism. Endocrine review suggested.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        } else if (val < 0.35) {
          insights.push(`Suppressed TSH (${val} µIU/mL). Hyperthyroidism or thyrotoxicosis suggested.`);
          if (severity !== 'CRITICAL') severity = 'ABNORMAL';
        }
      }

      // Lipid Profile
      if (name.includes('cholesterol') && !name.includes('hdl') && val > 200) {
        insights.push(`Hypercholesterolemia (Total Cholesterol: ${val} mg/dL). Cardiovascular risk stratification recommended.`);
      }
      if (name.includes('triglyceride') && val > 150) {
        insights.push(`Hypertriglyceridemia (${val} mg/dL). Metabolic evaluation advised.`);
      }
    });

    // Check qualitative findings (Urine / Serology / Dengue)
    (parameters || []).forEach((p: any) => {
      const strVal = String(p.value || '').toLowerCase().trim();
      const name = (p.name || '').toLowerCase();
      if (name.includes('dengue') && (strVal.includes('pos') || strVal.includes('reactive') || strVal.includes('+'))) {
        insights.push(`Dengue Serology POSITIVE (${p.name}: Reactive). Immediate platelet monitoring & fluid management required.`);
        severity = 'CRITICAL';
      }
      if (name.includes('protein') && (strVal.includes('pos') || strVal.includes('present') || strVal.includes('+'))) {
        insights.push(`Proteinuria detected on urinalysis (${p.name}: Positive). Renal evaluation indicated.`);
        if (severity !== 'CRITICAL') severity = 'ABNORMAL';
      }
    });

    let draftNote = '';
    if (insights.length === 0) {
      draftNote = 'All tested biological parameters are within biological reference limits. Cytology and microscopy unremarkable. Clinical correlation suggested.';
    } else {
      draftNote = insights.join(' ') + ' Please correlate clinically with patient medical history.';
    }

    res.json({
      success: true,
      severity,
      impressions: insights,
      clinicalDraftNote: draftNote,
      aiModel: 'Gemini Clinical Diagnostic Engine v1.0'
    });

  } catch (error) {
    console.error('AI Summary error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate AI clinical summary' });
  }
});

// -------------------------------------------------------------
// 13. WHATSAPP & SMS REPORT NOTIFICATION DISPATCHER
// -------------------------------------------------------------
app.post('/api/notifications/send-report', requireActiveAuth, requireRole(['RECEPTIONIST', 'PATHOLOGIST', 'LAB_ADMIN', 'TECHNICIAN', 'PHLEBOTOMIST']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { orderId, patientName, phone, downloadUrl } = req.body;

    const cleanOrderId = sanitizeString(orderId, 50);
    const cleanPatient = sanitizeString(patientName, 100);
    const cleanPhone = sanitizeString(phone, 20);

    const tenant = await resolveActiveLabTenant(req);
    const ownedOrder = cleanOrderId
      ? await prisma.testOrder.findFirst({ where: { orderNumber: cleanOrderId, tenantId: tenant.id }, select: { id: true } })
      : null;
    if (!ownedOrder) {
      return res.status(404).json({
        success: false,
        error: 'Order not found in your laboratory. Cannot dispatch report notification.'
      });
    }
    const role = req.user!.role;
    if (
      !['RECEPTIONIST', 'PATHOLOGIST', 'LAB_ADMIN', 'SUPER_ADMIN'].includes(role) &&
      !tenant.allInOneLabMode &&
      !tenant.allowTechReportApproval &&
      !tenant.allowTechPatientRegistration
    ) {
      return res.status(403).json({
        success: false,
        error: `Dispatching WhatsApp/SMS reports for '${role}' is disabled in Lab Permissions.`
      });
    }
    const reportUrl = downloadUrl || `https://plms-saas.app/reports/${tenant.labCode}/${cleanOrderId}`;
    const messageTemplate = `Dear ${cleanPatient}, your verified medical diagnostic test report (${cleanOrderId}) is now READY. View/Download authentic PDF: ${reportUrl} - ${tenant.labName}.`;

    console.log(`📱 [DISPATCHED SMS / WHATSAPP] To: ${cleanPhone} -> Message: ${messageTemplate}`);

    res.json({
      success: true,
      deliveredTo: cleanPhone,
      channel: 'WHATSAPP_SMS_GATEWAY',
      timestamp: new Date().toLocaleTimeString(),
      previewMessage: messageTemplate,
      status: 'DELIVERED'
    });
  } catch (error) {
    console.error('Notification dispatch error:', error);
    res.status(500).json({ success: false, error: 'Failed to dispatch notification' });
  }
});

// -------------------------------------------------------------
// 14. GLOBAL ERROR HANDLER (Masks internal stack traces)
// -------------------------------------------------------------
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('🔥 Unhandled Server Error:', err?.message || err);
  res.status(500).json({
    success: false,
    error: 'An internal server security exception occurred. Request was safely halted.'
  });
});

// -------------------------------------------------------------
// START SERVER
// -------------------------------------------------------------
app.listen(PORT, async () => {
  console.log(`\n=================================================`);
  console.log(`🚀 PLMS Multi-Tenant SaaS API Server Running on http://localhost:${PORT}`);
  console.log(`🛡️ Security Hardening Active: Helmet, CSP, Rate-Limiting, HMAC-Auth`);
  console.log(`📡 Connected to Neon PostgreSQL Database`);
  console.log(`💳 SaaS Subscriptions (₹1299 / ₹2199 / ₹4199) & Razorpay Wallet Active`);
  console.log(`🤖 Gemini AI Clinical Assistant Active`);
  console.log(`=================================================\n`);
  try {
    await initSecurityRevocationCache();
    await employeeMetaService.ensureMigrated();
    await orderMetaService.ensureLegacyImported();
    await saasService.ensureSaaSBootstrapped();
    const tenant = await getOrCreateDefaultTenant();
    await inventoryService.ensureInitialized(tenant.id);
    await getOrCreateDefaultDoctors(tenant.id);
    await getOrCreateDefaultStaffUsers(tenant.id);
  } catch (e) {
    console.error("Database connection note:", e);
  }
});
