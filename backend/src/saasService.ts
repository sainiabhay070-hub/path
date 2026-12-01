import crypto from 'crypto';
import { prisma } from './db';
import { catalogService } from './catalogService';
import { inventoryService } from './inventoryService';
import { employeeMetaService } from './employeeMetaService';
import { hashPassword, validatePasswordComplexity } from './securityService';

export interface SaasPlanDef {
  code: 'TRIAL' | '3_MONTH' | '6_MONTH' | '12_MONTH';
  name: string;
  price: number;
  durationDays: number;
  badge: string;
  savingsNote: string;
}

export const SAAS_PLANS: Record<string, SaasPlanDef> = {
  TRIAL: {
    code: 'TRIAL',
    name: 'Free Starter Trial',
    price: 0,
    durationDays: 7,
    badge: '7 Days Trial',
    savingsNote: 'Evaluate full LIMS features'
  },
  '3_MONTH': {
    code: '3_MONTH',
    name: '3 Months Premium',
    price: 1299,
    durationDays: 90,
    badge: 'Quarterly',
    savingsNote: '₹433/month • Standard Plan'
  },
  '6_MONTH': {
    code: '6_MONTH',
    name: '6 Months Premium',
    price: 2199,
    durationDays: 180,
    badge: 'Popular • Save 15%',
    savingsNote: '₹366/month • Best Value'
  },
  '12_MONTH': {
    code: '12_MONTH',
    name: '12 Months Annual Premium',
    price: 4199,
    durationDays: 365,
    badge: 'Annual • Best Rate',
    savingsNote: '₹350/month • Priority Support'
  }
};

export const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'superadmin@plms-saas.com').toLowerCase().trim();
export const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026';

export function isValidLogoInput(logoUrl?: string | null): boolean {
  if (!logoUrl) return true;
  const trimmed = logoUrl.trim();
  if (!trimmed) return true;
  if (trimmed.length > 350_000) return false; // Max ~250KB base64 image
  return (
    /^https?:\/\/[^\s"'<>]+$/i.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  );
}

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export function computeTenantSubscriptionState(tenant: {
  isActive: boolean;
  planExpiresAt?: Date | null;
  subscriptionStatus?: string;
  subscriptionPlan?: string;
}) {
  const now = Date.now();
  const expiresMs = tenant.planExpiresAt ? new Date(tenant.planExpiresAt).getTime() : null;
  const isExpired = expiresMs !== null && expiresMs < now;

  let effectiveStatus: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' = 'ACTIVE';
  if (!tenant.isActive) {
    effectiveStatus = 'SUSPENDED';
  } else if (isExpired) {
    effectiveStatus = 'EXPIRED';
  }

  const daysRemaining =
    expiresMs !== null ? Math.max(0, Math.ceil((expiresMs - now) / (1000 * 60 * 60 * 24))) : 365;

  return {
    effectiveStatus,
    isPlanActive: effectiveStatus === 'ACTIVE',
    daysRemaining
  };
}

export function formatTenantSummary(tenant: any) {
  const sub = computeTenantSubscriptionState(tenant);
  const planKey = tenant.subscriptionPlan || 'TRIAL';
  const planMeta = SAAS_PLANS[planKey] || SAAS_PLANS.TRIAL;
  return {
    id: tenant.id,
    labCode: tenant.labCode || 'LAB01',
    labName: tenant.labName,
    email: tenant.email,
    phone: tenant.phone,
    licenseNo: tenant.licenseNo || '',
    address: tenant.address || '',
    logoUrl: tenant.logoUrl || null,
    isPlatformTenant: Boolean(tenant.isPlatformTenant),
    isActive: Boolean(tenant.isActive),
    enableDoctorCommission: tenant.enableDoctorCommission !== false,
    allowTechReportApproval: Boolean(tenant.allowTechReportApproval),
    subscriptionPlan: planKey,
    planName: planMeta.name,
    planPrice: planMeta.price,
    planTotalDays: planMeta.durationDays,
    subscriptionStatus: sub.effectiveStatus,
    planStartedAt: tenant.planStartedAt ? new Date(tenant.planStartedAt).toISOString() : null,
    planExpiresAt: tenant.planExpiresAt ? new Date(tenant.planExpiresAt).toISOString() : null,
    daysRemaining: sub.daysRemaining,
    isPlanActive: sub.isPlanActive,
    walletBalance: Math.round((tenant.walletBalance || 0) * 100) / 100
  };
}

class SaasService {
  private bootstrapped = false;

  public async ensureSaaSBootstrapped() {
    if (this.bootstrapped) return;
    try {
      // 1. Locate or create Lab 1 ("City Care Pathology & Diagnostics")
      let primaryLab = await prisma.tenant.findFirst({
        where: { isPlatformTenant: false },
        orderBy: { createdAt: 'asc' },
        include: { branches: true }
      });

      if (!primaryLab) {
        const oneYearFromNow = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
        primaryLab = await prisma.tenant.create({
          data: {
            labCode: 'LAB01',
            labName: 'City Care Pathology & Diagnostics',
            email: 'central@citypathlab.com',
            phone: '9876543210',
            licenseNo: 'NABL-2026-908',
            address: 'Sector 14, Main Diagnostic Hub, Delhi - 110001',
            isPlatformTenant: false,
            isActive: true,
            enableDoctorCommission: true,
            allowTechReportApproval: false,
            subscriptionPlan: '12_MONTH',
            subscriptionStatus: 'ACTIVE',
            planExpiresAt: oneYearFromNow,
            walletBalance: 5000,
            branches: {
              create: {
                name: 'Central Lab Branch',
                city: 'Delhi',
                phone: '9876543210'
              }
            }
          },
          include: { branches: true }
        });
        console.log('🏥 Primary SaaS Lab 1 (City Care Pathology) provisioned on Cloud DB!');
      } else {
        // Guarantee Branch + Plan Expiry exist on legacy Lab 1
        const updates: any = {};
        if (!primaryLab.planExpiresAt) {
          updates.planExpiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
          updates.subscriptionStatus = 'ACTIVE';
          if (primaryLab.subscriptionPlan === 'TRIAL') {
            updates.subscriptionPlan = '12_MONTH';
          }
        }
        if (Object.keys(updates).length > 0) {
          primaryLab = await prisma.tenant.update({
            where: { id: primaryLab.id },
            data: updates,
            include: { branches: true }
          });
        }
        if (!primaryLab.branches || primaryLab.branches.length === 0) {
          const branch = await prisma.branch.create({
            data: {
              tenantId: primaryLab.id,
              name: 'Central Lab Branch',
              city: 'Delhi',
              phone: primaryLab.phone
            }
          });
          primaryLab.branches = [branch];
        }
      }

      // 2. Migrate any pre-SaaS (tenantId: null) rows safely to Lab 1 so zero data is lost
      await Promise.all([
        prisma.labTestCatalogRecord.updateMany({ where: { tenantId: null }, data: { tenantId: primaryLab.id } }),
        prisma.orderMetaRecord.updateMany({ where: { tenantId: null }, data: { tenantId: primaryLab.id } }),
        prisma.inventoryItemRecord.updateMany({ where: { tenantId: null }, data: { tenantId: primaryLab.id } }),
        prisma.inventoryLogRecord.updateMany({ where: { tenantId: null }, data: { tenantId: primaryLab.id } }),
        prisma.authAuditLogRecord.updateMany({ where: { tenantId: null }, data: { tenantId: primaryLab.id } })
      ]);

      await catalogService.ensureSeeded(primaryLab.id);
      await inventoryService.ensureInitialized(primaryLab.id);

      // 3. Ensure dedicated Platform Tenant + Super Admin Account exist
      let platformTenant = await prisma.tenant.findFirst({
        where: { isPlatformTenant: true },
        include: { branches: true }
      });

      if (!platformTenant) {
        platformTenant = await prisma.tenant.create({
          data: {
            labCode: 'PLATFORM',
            labName: 'PLMS SaaS Platform Control',
            email: 'platform@plms-saas.com',
            phone: '9999999999',
            isPlatformTenant: true,
            isActive: true,
            subscriptionPlan: '12_MONTH',
            subscriptionStatus: 'ACTIVE',
            planExpiresAt: new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000)
          },
          include: { branches: true }
        });
      }

      const existingSuperAdmin = await prisma.user.findUnique({
        where: { email: SUPER_ADMIN_EMAIL }
      });

      if (!existingSuperAdmin) {
        const superUser = await prisma.user.create({
          data: {
            tenantId: platformTenant.id,
            name: 'SaaS Super Admin',
            email: SUPER_ADMIN_EMAIL,
            passwordHash: hashPassword(SUPER_ADMIN_PASSWORD),
            role: 'SUPER_ADMIN',
            isActive: true
          }
        });
        await employeeMetaService.getOrCreateProfile(superUser);
        console.log(`👑 SaaS Super Admin provisioned (${SUPER_ADMIN_EMAIL})`);
      }

      this.bootstrapped = true;
    } catch (e) {
      console.error('SaaS Bootstrap error:', e);
    }
  }

  public async getPrimaryCustomerLab() {
    await this.ensureSaaSBootstrapped();
    return prisma.tenant.findFirst({
      where: { isPlatformTenant: false },
      orderBy: { createdAt: 'asc' },
      include: { branches: true }
    });
  }

  public async getTenantById(tenantId: string) {
    return prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { branches: true }
    });
  }

  public async generateNextLabCode(): Promise<string> {
    const existing = await prisma.tenant.findMany({
      where: { isPlatformTenant: false },
      select: { labCode: true }
    });
    const used = new Set(existing.map((t) => t.labCode.toUpperCase()));
    let num = existing.length + 1;
    while (used.has(`LAB${String(num).padStart(2, '0')}`)) {
      num++;
    }
    return `LAB${String(num).padStart(2, '0')}`;
  }

  public async listAllLabs() {
    await this.ensureSaaSBootstrapped();
    const labs = await prisma.tenant.findMany({
      where: { isPlatformTenant: false },
      orderBy: { createdAt: 'asc' },
      include: {
        branches: true,
        _count: {
          select: {
            users: true,
            patients: true,
            orders: true,
            labTestCatalog: true
          }
        },
        users: {
          where: { role: 'LAB_ADMIN' },
          take: 1,
          select: { id: true, name: true, email: true, isActive: true }
        }
      }
    });

    const [pendingRecharges, subByTenant, creditByTenant, billingByTenant] = await Promise.all([
      prisma.walletTransaction.findMany({
        where: { status: 'PENDING', type: 'CREDIT_UPI_MANUAL' },
        include: { tenant: { select: { id: true, labCode: true, labName: true, email: true } } },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.subscriptionLog.groupBy({
        by: ['tenantId'],
        _sum: { price: true },
        _count: { id: true }
      }),
      prisma.walletTransaction.groupBy({
        by: ['tenantId'],
        where: { status: 'COMPLETED', type: { startsWith: 'CREDIT' } },
        _sum: { amount: true }
      }),
      prisma.testOrder.groupBy({
        by: ['tenantId'],
        _sum: { totalAmount: true }
      })
    ]);

    const subMap = new Map(subByTenant.map((r) => [r.tenantId, { sum: Math.round(r._sum.price || 0), count: r._count.id }]));
    const creditMap = new Map(creditByTenant.map((r) => [r.tenantId, Math.round(r._sum.amount || 0)]));
    const billingMap = new Map(billingByTenant.map((r) => [r.tenantId, Math.round(r._sum.totalAmount || 0)]));

    const formattedLabs = labs.map((l) => {
      const summary = formatTenantSummary(l);
      const subInfo = subMap.get(l.id) || { sum: 0, count: 0 };
      const walletCredits = Math.max(creditMap.get(l.id) || 0, Math.round(l.walletBalance || 0));
      const labPatientBilling = billingMap.get(l.id) || 0;
      const planRevenue = subInfo.sum;
      return {
        ...summary,
        owner: l.users[0] || null,
        counts: {
          staff: l._count.users,
          patients: l._count.patients,
          orders: l._count.orders,
          tests: l._count.labTestCatalog
        },
        revenue: {
          planRevenue,
          walletCredits,
          totalReceived: Math.max(planRevenue, walletCredits),
          planRenewalsCount: subInfo.count,
          labPatientBilling
        }
      };
    });

    const totalSubscriptionRevenue = formattedLabs.reduce((s, l) => s + l.revenue.planRevenue, 0);
    const totalWalletCredits = formattedLabs.reduce((s, l) => s + l.revenue.walletCredits, 0);
    const totalCashCollected = formattedLabs.reduce((s, l) => s + l.revenue.totalReceived, 0);
    const expiringSoonCount = formattedLabs.filter((l) => l.subscriptionStatus === 'ACTIVE' && l.daysRemaining <= 7).length;

    return {
      labs: formattedLabs,
      pendingRecharges,
      platformStats: {
        totalLabs: formattedLabs.length,
        activeLabs: formattedLabs.filter((l) => l.subscriptionStatus === 'ACTIVE').length,
        expiringSoonCount,
        expiredOrSuspendedLabs: formattedLabs.filter((l) => l.subscriptionStatus !== 'ACTIVE').length,
        totalWalletLiability: Math.round(labs.reduce((s, l) => s + (l.walletBalance || 0), 0)),
        totalWalletCredits,
        totalSubscriptionRevenue,
        totalCashCollected,
        pendingRechargeCount: pendingRecharges.length
      }
    };
  }

  public async provisionLab(input: {
    labName: string;
    city?: string;
    phone: string;
    licenseNo?: string;
    address?: string;
    logoUrl?: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    enableDoctorCommission: boolean;
    allowTechReportApproval: boolean;
    initialPlan: 'TRIAL' | '3_MONTH' | '6_MONTH' | '12_MONTH';
    openingWalletBalance?: number;
    testCatalogMode: 'ALL' | 'CATEGORIES' | 'CUSTOM_PDF' | 'EMPTY';
    selectedCategories?: string[];
    pdfBuffer?: Buffer;
    pdfFilename?: string;
    createdByEmail: string;
  }) {
    await this.ensureSaaSBootstrapped();

    const cleanLabName = input.labName.trim();
    const cleanOwnerEmail = input.ownerEmail.trim().toLowerCase();
    const cleanPhone = input.phone.trim();

    if (cleanLabName.length < 3) {
      throw new Error('Laboratory name must be at least 3 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanOwnerEmail)) {
      throw new Error('Please enter a valid Lab Owner email address.');
    }
    const pwdCheck = validatePasswordComplexity(input.ownerPassword);
    if (!pwdCheck.valid) {
      throw new Error(pwdCheck.error || 'Owner password does not meet complexity requirements.');
    }
    if (!isValidLogoInput(input.logoUrl)) {
      throw new Error('Invalid Lab Logo format or image too large (keep logo under 250 KB PNG/JPG).');
    }

    const existingEmailUser = await prisma.user.findUnique({ where: { email: cleanOwnerEmail } });
    if (existingEmailUser) {
      throw new Error(`Email "${cleanOwnerEmail}" is already registered on another Lab account.`);
    }
    const existingTenantEmail = await prisma.tenant.findUnique({ where: { email: cleanOwnerEmail } });
    if (existingTenantEmail) {
      throw new Error(`A Lab with contact email "${cleanOwnerEmail}" already exists.`);
    }

    const plan = SAAS_PLANS[input.initialPlan] || SAAS_PLANS.TRIAL;
    const now = new Date();
    const planExpiresAt = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
    const openingWallet = Math.max(0, Number(input.openingWalletBalance) || 0);
    const labCode = await this.generateNextLabCode();

    const createdTenant = await prisma.tenant.create({
      data: {
        labCode,
        labName: cleanLabName,
        email: cleanOwnerEmail,
        phone: cleanPhone,
        licenseNo: input.licenseNo?.trim() || `${labCode}-2026`,
        address: input.address?.trim() || `${input.city?.trim() || 'Main Diagnostic Center'}`,
        logoUrl: input.logoUrl?.trim() || null,
        isPlatformTenant: false,
        isActive: true,
        enableDoctorCommission: Boolean(input.enableDoctorCommission),
        allowTechReportApproval: Boolean(input.allowTechReportApproval),
        subscriptionPlan: plan.code,
        subscriptionStatus: 'ACTIVE',
        planStartedAt: now,
        planExpiresAt,
        walletBalance: openingWallet,
        branches: {
          create: {
            name: `${cleanLabName} — Main Branch`,
            city: input.city?.trim() || 'Main City',
            phone: cleanPhone
          }
        }
      },
      include: { branches: true }
    });

    // Provision Lab Owner (LAB_ADMIN)
    const ownerUser = await prisma.user.create({
      data: {
        tenantId: createdTenant.id,
        branchId: createdTenant.branches[0]?.id || null,
        name: input.ownerName.trim(),
        email: cleanOwnerEmail,
        passwordHash: hashPassword(input.ownerPassword),
        role: 'LAB_ADMIN',
        isActive: true
      }
    });
    await employeeMetaService.upsertProfile(ownerUser, {
      phone: cleanPhone,
      department: 'Lab Ownership & Administration',
      designation: 'Laboratory Owner / Director'
    });

    // Seed Walk-in doctor + isolated Inventory
    await prisma.doctor.create({
      data: {
        tenantId: createdTenant.id,
        fullName: 'Self / Walk-in',
        degree: 'N/A',
        hospital: 'Direct Patient',
        phone: '0000000000',
        commissionPct: 0.0
      }
    });
    await inventoryService.ensureInitialized(createdTenant.id);

    // Provision selected Blood / Sample Tests
    const provisionedTestCount = await catalogService.provisionCatalogForTenant(createdTenant.id, {
      mode: input.testCatalogMode || 'ALL',
      selectedCategories: input.selectedCategories,
      pdfBuffer: input.pdfBuffer,
      pdfFilename: input.pdfFilename
    });

    // Log Subscription + Opening Wallet
    await prisma.subscriptionLog.create({
      data: {
        tenantId: createdTenant.id,
        planCode: plan.code,
        planName: plan.name,
        price: plan.price,
        durationDays: plan.durationDays,
        paymentSource: 'SUPER_ADMIN_GRANT',
        startsAt: now,
        expiresAt: planExpiresAt
      }
    });

    if (openingWallet > 0) {
      await prisma.walletTransaction.create({
        data: {
          tenantId: createdTenant.id,
          type: 'CREDIT_SUPER_ADMIN',
          amount: openingWallet,
          balanceAfter: openingWallet,
          description: `Opening Wallet Balance seeded at Lab provisioning`,
          paymentMethod: 'ADMIN_MANUAL',
          paymentRef: `OPEN-${labCode}-${Date.now()}`,
          status: 'COMPLETED',
          performedBy: input.createdByEmail
        }
      });
    }

    return {
      lab: formatTenantSummary(createdTenant),
      owner: {
        id: ownerUser.id,
        name: ownerUser.name,
        email: ownerUser.email,
        role: ownerUser.role
      },
      provisionedTestCount
    };
  }

  public async createRazorpayOrder(tenant: any, amountInRupees: number, receiptTag: string, notes: Record<string, string>) {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      throw new Error('Razorpay API keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server yet.');
    }

    const amountPaise = Math.round(amountInRupees * 100);
    if (amountPaise < 100) {
      throw new Error('Minimum online recharge amount is ₹1.');
    }

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `${tenant.labCode}-${receiptTag}-${Date.now()}`.slice(0, 40),
        notes
      })
    });

    const data: any = await resp.json();
    if (!resp.ok || !data.id) {
      throw new Error(data?.error?.description || 'Failed to create Razorpay payment order');
    }

    return {
      orderId: data.id,
      amountPaise: data.amount,
      amountRupees: amountInRupees,
      currency: data.currency || 'INR',
      keyId
    };
  }

  public verifyRazorpaySignature(orderId: string, paymentId: string, signature: string): boolean {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret || !orderId || !paymentId || !signature) return false;
    const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    const bufA = Buffer.from(expected, 'utf8');
    const bufB = Buffer.from(signature.trim(), 'utf8');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }

  public async creditWalletFromRazorpay(
    tenantId: string,
    amountInRupees: number,
    razorpayPaymentId: string,
    razorpayOrderId: string,
    performedBy: string
  ) {
    return prisma.$transaction(async (tx) => {
      const existingRef = await tx.walletTransaction.findUnique({
        where: { paymentRef: razorpayPaymentId }
      });
      if (existingRef) {
        const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
        return { duplicate: true, transaction: existingRef, walletBalance: tenant?.walletBalance || 0 };
      }

      const updatedTenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { walletBalance: { increment: amountInRupees } }
      });

      const txRecord = await tx.walletTransaction.create({
        data: {
          tenantId,
          type: 'CREDIT_RAZORPAY',
          amount: amountInRupees,
          balanceAfter: updatedTenant.walletBalance,
          description: `Online Razorpay Wallet Recharge (${razorpayOrderId})`,
          paymentMethod: 'RAZORPAY',
          paymentRef: razorpayPaymentId,
          status: 'COMPLETED',
          performedBy
        }
      });

      return { duplicate: false, transaction: txRecord, walletBalance: updatedTenant.walletBalance };
    });
  }

  public async submitManualUpiRechargeRequest(tenantId: string, amount: number, utrNumber: string, performedBy: string) {
    const cleanUtr = utrNumber.trim().toUpperCase();
    if (cleanUtr.length < 6) {
      throw new Error('Please enter a valid 6+ character UPI/UTR transaction reference.');
    }
    if (amount < 100 || amount > 500000) {
      throw new Error('Recharge amount must be between ₹100 and ₹5,00,000.');
    }
    const existingRef = await prisma.walletTransaction.findUnique({ where: { paymentRef: `UTR-${cleanUtr}` } });
    if (existingRef) {
      throw new Error('This UTR/Transaction reference has already been submitted.');
    }

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new Error('Laboratory not found');

    return prisma.walletTransaction.create({
      data: {
        tenantId,
        type: 'CREDIT_UPI_MANUAL',
        amount,
        balanceAfter: tenant.walletBalance,
        description: `UPI Recharge Request (UTR: ${cleanUtr}) — Awaiting Super Admin verification`,
        paymentMethod: 'UPI',
        paymentRef: `UTR-${cleanUtr}`,
        status: 'PENDING',
        performedBy
      }
    });
  }

  public async resolveManualRechargeRequest(txId: string, action: 'APPROVE' | 'REJECT', performedBy: string) {
    return prisma.$transaction(async (tx) => {
      const record = await tx.walletTransaction.findUnique({ where: { id: txId } });
      if (!record) throw new Error('Wallet recharge request not found');
      if (record.status !== 'PENDING') {
        throw new Error(`Request is already ${record.status}`);
      }

      if (action === 'REJECT') {
        const rejected = await tx.walletTransaction.update({
          where: { id: record.id },
          data: {
            status: 'REJECTED',
            description: `${record.description} [Rejected by ${performedBy}]`,
            performedBy
          }
        });
        return { transaction: rejected };
      }

      const updatedTenant = await tx.tenant.update({
        where: { id: record.tenantId },
        data: { walletBalance: { increment: record.amount } }
      });

      const approved = await tx.walletTransaction.update({
        where: { id: record.id },
        data: {
          status: 'COMPLETED',
          balanceAfter: updatedTenant.walletBalance,
          description: `Verified UPI Recharge (+₹${record.amount}) [${record.paymentRef}]`,
          performedBy
        }
      });

      return { transaction: approved, walletBalance: updatedTenant.walletBalance };
    });
  }

  public async superAdminAdjustWallet(
    tenantId: string,
    amount: number,
    action: 'CREDIT' | 'DEBIT',
    note: string,
    performedBy: string
  ) {
    if (amount <= 0 || amount > 500000) {
      throw new Error('Amount must be between ₹1 and ₹5,00,000.');
    }
    return prisma.$transaction(async (tx) => {
      if (action === 'DEBIT') {
        const res = await tx.tenant.updateMany({
          where: { id: tenantId, walletBalance: { gte: amount } },
          data: { walletBalance: { decrement: amount } }
        });
        if (res.count === 0) {
          throw new Error('Insufficient Lab Wallet balance for deduction.');
        }
      } else {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { walletBalance: { increment: amount } }
        });
      }

      const updated = await tx.tenant.findUnique({ where: { id: tenantId } });
      const txRecord = await tx.walletTransaction.create({
        data: {
          tenantId,
          type: action === 'CREDIT' ? 'CREDIT_SUPER_ADMIN' : 'DEBIT_ADMIN',
          amount,
          balanceAfter: updated?.walletBalance || 0,
          description: note.trim() || `Super Admin ${action === 'CREDIT' ? 'Manual Credit' : 'Manual Adjustment'}`,
          paymentMethod: 'ADMIN_MANUAL',
          paymentRef: `SA-${Date.now()}-${crypto.randomInt(100, 999)}`,
          status: 'COMPLETED',
          performedBy
        }
      });

      return { walletBalance: updated?.walletBalance || 0, transaction: txRecord };
    });
  }

  public async purchasePlanFromWallet(tenantId: string, planCode: string, performedBy: string) {
    const plan = SAAS_PLANS[planCode];
    if (!plan || plan.price <= 0) {
      throw new Error('Invalid subscription plan selected. Choose 3_MONTH (₹1299), 6_MONTH (₹2199), or 12_MONTH (₹4199).');
    }

    return prisma.$transaction(async (tx) => {
      // Atomic conditional balance deduction prevents concurrent race conditions
      const deductResult = await tx.tenant.updateMany({
        where: { id: tenantId, walletBalance: { gte: plan.price } },
        data: { walletBalance: { decrement: plan.price } }
      });

      if (deductResult.count === 0) {
        throw new Error(
          `Insufficient Wallet balance for ${plan.name} (₹${plan.price}). Please recharge your Lab Wallet first.`
        );
      }

      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new Error('Laboratory not found');

      const now = new Date();
      const baseDate =
        tenant.planExpiresAt && new Date(tenant.planExpiresAt).getTime() > now.getTime()
          ? new Date(tenant.planExpiresAt)
          : now;
      const newExpiresAt = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

      const updatedTenant = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          subscriptionPlan: plan.code,
          subscriptionStatus: 'ACTIVE',
          planStartedAt: tenant.planStartedAt || now,
          planExpiresAt: newExpiresAt
        }
      });

      const txRecord = await tx.walletTransaction.create({
        data: {
          tenantId,
          type: 'DEBIT_PLAN',
          amount: plan.price,
          balanceAfter: updatedTenant.walletBalance,
          description: `Activated ${plan.name} (${plan.durationDays} days)`,
          paymentMethod: 'WALLET',
          paymentRef: `PLAN-${plan.code}-${Date.now()}-${crypto.randomInt(100, 999)}`,
          status: 'COMPLETED',
          performedBy
        }
      });

      const subLog = await tx.subscriptionLog.create({
        data: {
          tenantId,
          planCode: plan.code,
          planName: plan.name,
          price: plan.price,
          durationDays: plan.durationDays,
          paymentSource: 'WALLET',
          paymentRef: txRecord.paymentRef,
          startsAt: now,
          expiresAt: newExpiresAt
        }
      });

      return {
        tenant: formatTenantSummary(updatedTenant),
        transaction: txRecord,
        subscription: subLog
      };
    });
  }

  public async activatePlanDirect(
    tenantId: string,
    planCode: string,
    source: 'SUPER_ADMIN_GRANT' | 'RAZORPAY',
    paymentRef: string,
    performedBy: string
  ) {
    const plan = SAAS_PLANS[planCode];
    if (!plan) throw new Error('Invalid subscription plan code');

    return prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new Error('Laboratory not found');

      const now = new Date();
      const baseDate =
        tenant.planExpiresAt && new Date(tenant.planExpiresAt).getTime() > now.getTime()
          ? new Date(tenant.planExpiresAt)
          : now;
      const newExpiresAt = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

      const updatedTenant = await tx.tenant.update({
        where: { id: tenantId },
        data: {
          subscriptionPlan: plan.code,
          subscriptionStatus: 'ACTIVE',
          isActive: true,
          planStartedAt: now,
          planExpiresAt: newExpiresAt
        }
      });

      const subLog = await tx.subscriptionLog.create({
        data: {
          tenantId,
          planCode: plan.code,
          planName: plan.name,
          price: plan.price,
          durationDays: plan.durationDays,
          paymentSource: source,
          paymentRef,
          startsAt: now,
          expiresAt: newExpiresAt
        }
      });

      return { tenant: formatTenantSummary(updatedTenant), subscription: subLog, performedBy };
    });
  }
}

export const saasService = new SaasService();
