import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { prisma } from './db';

export type AttendanceStatus = 'ON_DUTY' | 'ON_LEAVE' | 'OFF_SHIFT';

export interface EmployeeHRProfile {
  userId: string;
  empCode: string;
  phone: string;
  department: string;
  designation: string;
  shift: string;
  joiningDate: string;
  salary: number;
  attendanceStatus: AttendanceStatus;
  lastLoginAt?: string | null;
  lastLoginIp?: string | null;
  tokenInvalidBefore?: number;
  updatedAt: string;
}

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'ACCOUNT_LOCKED'
  | 'ACCOUNT_PENDING'
  | 'ACCOUNT_CREATED'
  | 'PROFILE_UPDATED'
  | 'STATUS_CHANGED'
  | 'PASSWORD_RESET'
  | 'ACCOUNT_DELETED';

export interface AuthAuditLog {
  id: string;
  tenantId?: string | null;
  userId?: string | null;
  employeeName: string;
  email: string;
  role?: string | null;
  action: AuditAction;
  details: string;
  ipAddress: string;
  timestamp: string;
}

const LEGACY_META_FILE = path.join(__dirname, '..', 'data', 'employees_meta.json');

const ROLE_DEFAULTS: Record<string, { department: string; designation: string; shift: string; salary: number }> = {
  PATHOLOGIST: {
    department: 'Pathology & Reporting',
    designation: 'M.D. (Pathology) | Consultant',
    shift: 'Morning (09:00 AM - 05:00 PM)',
    salary: 125000
  },
  TECHNICIAN: {
    department: 'Hematology & Biochemistry Lab',
    designation: 'Senior Lab Analyst (DMLT)',
    shift: 'Morning (07:30 AM - 03:30 PM)',
    salary: 32000
  },
  RECEPTIONIST: {
    department: 'Front Desk & Billing',
    designation: 'Patient Care & Billing Executive',
    shift: 'Morning (08:00 AM - 04:00 PM)',
    salary: 22000
  },
  PHLEBOTOMIST: {
    department: 'Sample Collection & Home Visit',
    designation: 'Certified Phlebotomist',
    shift: 'Morning (07:00 AM - 03:00 PM)',
    salary: 20000
  },
  LAB_ADMIN: {
    department: 'Administration & HR',
    designation: 'Laboratory Director / Manager',
    shift: 'Full Day (09:00 AM - 06:00 PM)',
    salary: 75000
  },
  SUPER_ADMIN: {
    department: 'Corporate Administration',
    designation: 'System Super Administrator',
    shift: 'Full Day (09:00 AM - 06:00 PM)',
    salary: 95000
  }
};

class EmployeeMetaService {
  private migrated = false;
  private tokenInvalidCache = new Map<string, number>();

  public async ensureMigrated() {
    if (this.migrated) return;
    this.migrated = true;
    try {
      const existingProfiles = await prisma.employeeProfileRecord.count();
      if (existingProfiles === 0 && fs.existsSync(LEGACY_META_FILE)) {
        const raw = JSON.parse(fs.readFileSync(LEGACY_META_FILE, 'utf8'));
        const profiles = raw.profiles || {};
        const tokenInvalidBefore = raw.tokenInvalidBefore || {};

        for (const [userId, p] of Object.entries<any>(profiles)) {
          const invalidTs = Number(tokenInvalidBefore[userId] || 0);
          await prisma.employeeProfileRecord.upsert({
            where: { userId },
            create: {
              userId,
              empCode: p.empCode || `EMP-${crypto.randomInt(1001, 9999)}`,
              phone: p.phone || '+91 98100 00000',
              department: p.department || 'General Lab',
              designation: p.designation || 'Staff',
              shift: p.shift || 'Morning Shift',
              joiningDate: p.joiningDate || new Date().toISOString().split('T')[0],
              salary: Number(p.salary || 25000),
              attendanceStatus: p.attendanceStatus || 'ON_DUTY',
              lastLoginAt: p.lastLoginAt || null,
              lastLoginIp: p.lastLoginIp || null,
              tokenInvalidBefore: invalidTs
            },
            update: {}
          });
          if (invalidTs > 0) this.tokenInvalidCache.set(userId, invalidTs);
        }

        const logs = Array.isArray(raw.auditLogs) ? raw.auditLogs : [];
        for (const l of logs.slice(0, 100)) {
          await prisma.authAuditLogRecord.upsert({
            where: { id: l.id },
            create: {
              id: l.id,
              userId: l.userId || null,
              employeeName: l.employeeName || 'Staff',
              email: l.email || '',
              role: l.role || null,
              action: l.action || 'LOGIN_SUCCESS',
              details: l.details || '',
              ipAddress: l.ipAddress || 'unknown',
              timestamp: l.timestamp ? new Date(l.timestamp) : new Date()
            },
            update: {}
          });
        }
        console.log('☁️ Employee HR profiles & audit logs migrated into Neon Cloud PostgreSQL!');
      } else {
        const rows = await prisma.employeeProfileRecord.findMany({
          where: { tokenInvalidBefore: { gt: 0 } },
          select: { userId: true, tokenInvalidBefore: true }
        });
        for (const r of rows) {
          this.tokenInvalidCache.set(r.userId, r.tokenInvalidBefore);
        }
      }
    } catch (e) {
      console.log('EmployeeMeta init note:', e);
    }
  }

  private async generateNextEmpCode(): Promise<string> {
    const existing = await prisma.employeeProfileRecord.findMany({ select: { empCode: true } });
    let maxSeq = 1000;
    for (const r of existing) {
      const m = /^EMP-(\d+)$/.exec(r.empCode);
      if (m) {
        const num = parseInt(m[1]!, 10);
        if (num > maxSeq) maxSeq = num;
      }
    }
    return `EMP-${maxSeq + 1}`;
  }

  public async getOrCreateProfile(user: { id: string; role: string; email: string; createdAt?: Date }): Promise<EmployeeHRProfile> {
    await this.ensureMigrated();
    const existing = await prisma.employeeProfileRecord.findUnique({ where: { userId: user.id } });
    if (existing) {
      return this.mapProfile(existing);
    }

    const defaults = ROLE_DEFAULTS[user.role] || ROLE_DEFAULTS.RECEPTIONIST;
    const empCode = await this.generateNextEmpCode();
    const joiningDate = (user.createdAt ? new Date(user.createdAt) : new Date()).toISOString().split('T')[0];

    let phone = '+91 98100 00000';
    if (user.email.includes('pathologist')) phone = '+91 98111 22334';
    else if (user.email.includes('tech')) phone = '+91 98222 33445';
    else if (user.email.includes('reception')) phone = '+91 98333 44556';
    else if (user.email.includes('admin')) phone = '+91 98999 88776';

    const created = await prisma.employeeProfileRecord.create({
      data: {
        userId: user.id,
        empCode,
        phone,
        department: defaults.department,
        designation: defaults.designation,
        shift: defaults.shift,
        joiningDate,
        salary: defaults.salary,
        attendanceStatus: 'ON_DUTY',
        tokenInvalidBefore: 0
      }
    });
    return this.mapProfile(created);
  }

  public async getAllProfilesMap(): Promise<Map<string, EmployeeHRProfile>> {
    await this.ensureMigrated();
    const rows = await prisma.employeeProfileRecord.findMany();
    const map = new Map<string, EmployeeHRProfile>();
    for (const r of rows) {
      map.set(r.userId, this.mapProfile(r));
    }
    return map;
  }

  public async upsertProfile(
    user: { id: string; role: string; email: string; createdAt?: Date },
    updates: Partial<Omit<EmployeeHRProfile, 'userId' | 'empCode'>>
  ): Promise<EmployeeHRProfile> {
    const current = await this.getOrCreateProfile(user);
    const updated = await prisma.employeeProfileRecord.update({
      where: { userId: user.id },
      data: {
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.department !== undefined ? { department: updates.department } : {}),
        ...(updates.designation !== undefined ? { designation: updates.designation } : {}),
        ...(updates.shift !== undefined ? { shift: updates.shift } : {}),
        ...(updates.joiningDate !== undefined ? { joiningDate: updates.joiningDate } : {}),
        ...(updates.salary !== undefined ? { salary: updates.salary } : {}),
        ...(updates.attendanceStatus !== undefined ? { attendanceStatus: updates.attendanceStatus } : {}),
        ...(updates.lastLoginAt !== undefined ? { lastLoginAt: updates.lastLoginAt } : {}),
        ...(updates.lastLoginIp !== undefined ? { lastLoginIp: updates.lastLoginIp } : {}),
        ...(updates.tokenInvalidBefore !== undefined ? { tokenInvalidBefore: updates.tokenInvalidBefore } : {})
      }
    });
    return this.mapProfile(updated || current);
  }

  public async deleteProfile(userId: string) {
    this.tokenInvalidCache.delete(userId);
    await prisma.employeeProfileRecord.deleteMany({ where: { userId } });
  }

  public async revokeUserTokensBefore(userId: string, timestampSec?: number) {
    const ts = timestampSec ?? Math.floor(Date.now() / 1000);
    this.tokenInvalidCache.set(userId, ts);
    await prisma.employeeProfileRecord.updateMany({
      where: { userId },
      data: { tokenInvalidBefore: ts }
    });
  }

  public async getUserTokenInvalidBefore(userId: string): Promise<number> {
    if (this.tokenInvalidCache.has(userId)) {
      return this.tokenInvalidCache.get(userId) || 0;
    }
    const row = await prisma.employeeProfileRecord.findUnique({
      where: { userId },
      select: { tokenInvalidBefore: true }
    });
    const val = row?.tokenInvalidBefore || 0;
    this.tokenInvalidCache.set(userId, val);
    return val;
  }

  public async recordAudit(entry: Omit<AuthAuditLog, 'id' | 'timestamp'>): Promise<AuthAuditLog> {
    await this.ensureMigrated();
    const id = `AUD-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const row = await prisma.authAuditLogRecord.create({
      data: {
        id,
        tenantId: entry.tenantId || null,
        userId: entry.userId || null,
        employeeName: entry.employeeName,
        email: entry.email,
        role: entry.role || null,
        action: entry.action,
        details: entry.details,
        ipAddress: entry.ipAddress
      }
    });
    return {
      id: row.id,
      tenantId: row.tenantId,
      userId: row.userId,
      employeeName: row.employeeName,
      email: row.email,
      role: row.role,
      action: row.action as AuditAction,
      details: row.details,
      ipAddress: row.ipAddress,
      timestamp: row.timestamp.toISOString()
    };
  }

  public async getAuditLogs(limit = 100, tenantId?: string): Promise<AuthAuditLog[]> {
    await this.ensureMigrated();
    const rows = await prisma.authAuditLogRecord.findMany({
      where: tenantId ? { tenantId } : undefined,
      orderBy: { timestamp: 'desc' },
      take: limit
    });
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      userId: row.userId,
      employeeName: row.employeeName,
      email: row.email,
      role: row.role,
      action: row.action as AuditAction,
      details: row.details,
      ipAddress: row.ipAddress,
      timestamp: row.timestamp.toISOString()
    }));
  }

  private mapProfile(r: any): EmployeeHRProfile {
    return {
      userId: r.userId,
      empCode: r.empCode,
      phone: r.phone,
      department: r.department,
      designation: r.designation,
      shift: r.shift,
      joiningDate: r.joiningDate,
      salary: r.salary,
      attendanceStatus: r.attendanceStatus as AttendanceStatus,
      lastLoginAt: r.lastLoginAt || null,
      lastLoginIp: r.lastLoginIp || null,
      tokenInvalidBefore: r.tokenInvalidBefore || 0,
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : new Date().toISOString()
    };
  }
}

export const employeeMetaService = new EmployeeMetaService();
