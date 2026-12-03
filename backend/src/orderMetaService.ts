import fs from 'fs';
import path from 'path';
import { prisma } from './db';

export interface OrderMeta {
  orderNumber: string;
  tests: string;
  testsList: any[];
  testResults: any[];
  notes: string;
  approvedByName?: string | null;
  refDoctorName?: string | null;
  updatedAt: string;
}

const LEGACY_META_FILE = path.join(__dirname, '..', 'data', 'orders_meta.json');

class OrderMetaService {
  private seededFromJson = false;

  public async ensureLegacyImported() {
    this.seededFromJson = true;
  }

  public async saveOrderInit(
    orderNumber: string,
    tests: string,
    testsList: any[] = [],
    tenantId?: string,
    refDoctorName?: string | null
  ) {
    await this.ensureLegacyImported();
    const normalizedDoctor = refDoctorName && refDoctorName.trim() ? refDoctorName.trim() : null;
    const record = await prisma.orderMetaRecord.upsert({
      where: { orderNumber },
      create: {
        orderNumber,
        tenantId: tenantId || null,
        tests,
        testsListJson: testsList,
        testResultsJson: [],
        notes: '',
        refDoctorName: normalizedDoctor
      },
      update: {
        ...(tenantId ? { tenantId } : {}),
        tests,
        testsListJson: testsList,
        ...(normalizedDoctor !== undefined ? { refDoctorName: normalizedDoctor } : {})
      }
    });
    return this.mapRecord(record);
  }

  public async saveResults(orderNumber: string, results: any[], notes = '', tenantId?: string) {
    await this.ensureLegacyImported();
    const existing = await prisma.orderMetaRecord.findUnique({ where: { orderNumber } });
    const record = await prisma.orderMetaRecord.upsert({
      where: { orderNumber },
      create: {
        orderNumber,
        tenantId: tenantId || null,
        tests: existing?.tests || 'Complete Blood Count (CBC)',
        testsListJson: existing?.testsListJson || [],
        testResultsJson: results,
        notes: notes || ''
      },
      update: {
        ...(tenantId ? { tenantId } : {}),
        testResultsJson: results,
        ...(notes !== undefined ? { notes } : {})
      }
    });
    return this.mapRecord(record);
  }

  public async saveApprovalMeta(orderNumber: string, approvedByName: string, tenantId?: string) {
    await this.ensureLegacyImported();
    await prisma.orderMetaRecord.upsert({
      where: { orderNumber },
      create: {
        orderNumber,
        tenantId: tenantId || null,
        tests: 'Complete Blood Count (CBC)',
        testsListJson: [],
        testResultsJson: [],
        notes: '',
        approvedByName
      },
      update: {
        ...(tenantId ? { tenantId } : {}),
        approvedByName
      }
    });
  }

  public async getAllMetasMap(tenantId?: string): Promise<Map<string, OrderMeta>> {
    await this.ensureLegacyImported();
    const rows = await prisma.orderMetaRecord.findMany({
      where: tenantId ? { tenantId } : undefined
    });
    const map = new Map<string, OrderMeta>();
    for (const r of rows) {
      map.set(r.orderNumber, this.mapRecord(r));
    }
    return map;
  }

  public async resetAll(tenantId?: string) {
    await prisma.orderMetaRecord.deleteMany({
      where: tenantId ? { tenantId } : {}
    });
  }

  private mapRecord(r: any): OrderMeta {
    return {
      orderNumber: r.orderNumber,
      tests: r.tests,
      testsList: Array.isArray(r.testsListJson) ? r.testsListJson : [],
      testResults: Array.isArray(r.testResultsJson) ? r.testResultsJson : [],
      notes: r.notes || '',
      approvedByName: r.approvedByName || null,
      refDoctorName: r.refDoctorName || null,
      updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : new Date().toISOString()
    };
  }
}

export const orderMetaService = new OrderMetaService();
