import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { prisma } from './db';

export interface InventoryItem {
  id: string;
  name: string;
  code: string;
  category: 'Vials' | 'Reagents' | 'Consumables' | string;
  currentStock: number;
  initialStock: number;
  unit: string;
  reorderLevel: number;
  costPerUnit: number;
  lastUpdated: string;
}

export interface InventoryLog {
  id: string;
  orderNumber: string;
  patientName: string;
  action: 'AUTO_DEDUCT' | 'MANUAL_REFILL' | string;
  details: string;
  timestamp: string;
}

export interface InventoryState {
  items: InventoryItem[];
  logs: InventoryLog[];
}

const LEGACY_DATA_FILE = path.join(__dirname, '../data/inventory.json');

const INITIAL_ITEMS: InventoryItem[] = [
  {
    id: 'inv-1',
    name: 'EDTA Vacutainer Vials (Purple 3ml)',
    code: 'VIAL-EDTA',
    category: 'Vials',
    currentStock: 120,
    initialStock: 150,
    unit: 'vials',
    reorderLevel: 25,
    costPerUnit: 6.5,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-2',
    name: 'SST Gel & Clot Activator Vials (Yellow 4ml)',
    code: 'VIAL-SST',
    category: 'Vials',
    currentStock: 95,
    initialStock: 120,
    unit: 'vials',
    reorderLevel: 20,
    costPerUnit: 8.0,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-3',
    name: 'Sodium Fluoride Vials (Grey 2ml)',
    code: 'VIAL-GREY',
    category: 'Vials',
    currentStock: 75,
    initialStock: 100,
    unit: 'vials',
    reorderLevel: 15,
    costPerUnit: 5.0,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-4',
    name: 'CBC 5-Part Lyse & Diluent Kit (Automated)',
    code: 'KIT-CBC',
    category: 'Reagents',
    currentStock: 280,
    initialStock: 300,
    unit: 'tests',
    reorderLevel: 40,
    costPerUnit: 22.0,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-5',
    name: 'Biochemistry Multi-Enzyme Reagent (LFT/KFT/Lipid)',
    code: 'KIT-BIO',
    category: 'Reagents',
    currentStock: 210,
    initialStock: 250,
    unit: 'tests',
    reorderLevel: 35,
    costPerUnit: 30.0,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-6',
    name: 'CLIA Thyroid Micro-well Cartridge (T3/T4/TSH)',
    code: 'KIT-THYROID',
    category: 'Reagents',
    currentStock: 65,
    initialStock: 80,
    unit: 'tests',
    reorderLevel: 15,
    costPerUnit: 45.0,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-7',
    name: 'Sterile Urine & Stool Collection Containers',
    code: 'CON-URINE',
    category: 'Consumables',
    currentStock: 140,
    initialStock: 150,
    unit: 'cups',
    reorderLevel: 30,
    costPerUnit: 4.5,
    lastUpdated: 'Initial Stock'
  },
  {
    id: 'inv-8',
    name: 'Rapid Serology Immunoassay Cassettes (Dengue/Malaria/HIV)',
    code: 'KIT-SERO',
    category: 'Reagents',
    currentStock: 42,
    initialStock: 50,
    unit: 'cards',
    reorderLevel: 10,
    costPerUnit: 65.0,
    lastUpdated: 'Initial Stock'
  }
];

class InventoryService {
  private seededTenants = new Set<string>();

  public async ensureInitialized(tenantId: string) {
    if (!tenantId || this.seededTenants.has(tenantId)) return;
    try {
      const count = await prisma.inventoryItemRecord.count({ where: { tenantId } });
      if (count === 0) {
        let seedItems = INITIAL_ITEMS;
        let seedLogs: InventoryLog[] = [];

        const totalGlobal = await prisma.inventoryItemRecord.count();
        if (totalGlobal === 0 && fs.existsSync(LEGACY_DATA_FILE)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(LEGACY_DATA_FILE, 'utf8'));
            if (Array.isArray(parsed.items) && parsed.items.length > 0) seedItems = parsed.items;
            if (Array.isArray(parsed.logs)) seedLogs = parsed.logs;
          } catch {}
        }

        const prefix = tenantId.slice(0, 8);
        await prisma.inventoryItemRecord.createMany({
          data: seedItems.map((i) => ({
            ...i,
            id: `${prefix}-${i.code.toLowerCase()}`,
            tenantId
          })),
          skipDuplicates: true
        });
        if (seedLogs.length > 0 && totalGlobal === 0) {
          await prisma.inventoryLogRecord.createMany({
            data: seedLogs.slice(0, 50).map((l) => ({ ...l, tenantId })),
            skipDuplicates: true
          });
        }
      }
      this.seededTenants.add(tenantId);
    } catch (e) {
      console.log('Inventory init note:', e);
    }
  }

  public async getInventory(tenantId: string): Promise<InventoryState> {
    await this.ensureInitialized(tenantId);
    const [items, logs] = await Promise.all([
      prisma.inventoryItemRecord.findMany({ where: { tenantId }, orderBy: { id: 'asc' } }),
      prisma.inventoryLogRecord.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 50 })
    ]);
    return { items, logs };
  }

  public async deductForOrder(tenantId: string, orderNumber: string, patientName: string, testsList: any[]) {
    await this.ensureInitialized(tenantId);
    const items = await prisma.inventoryItemRecord.findMany({ where: { tenantId } });
    const itemByCode = new Map(items.map((i) => [i.code.toUpperCase(), i]));
    const deducted: string[] = [];
    const codesUsed = new Set<string>();

    (testsList || []).forEach((t) => {
      const name = String(t.name || '').toLowerCase();
      const vial = String(t.vial || '').toLowerCase();
      const cat = String(t.category || '').toLowerCase();

      if (vial.includes('purple') || name.includes('cbc') || name.includes('hb') || name.includes('hba1c')) {
        codesUsed.add('VIAL-EDTA');
      }
      if (vial.includes('yellow') || vial.includes('sst') || vial.includes('red')) {
        codesUsed.add('VIAL-SST');
      }
      if (vial.includes('grey') || name.includes('glucose') || name.includes('sugar')) {
        codesUsed.add('VIAL-GREY');
      }
      if (vial.includes('cup') || cat.includes('clinical') || name.includes('urine') || name.includes('stool')) {
        codesUsed.add('CON-URINE');
      }

      if (cat.includes('hematology') || name.includes('cbc') || name.includes('hb')) {
        codesUsed.add('KIT-CBC');
      }
      if (cat.includes('biochem') || name.includes('lft') || name.includes('kft') || name.includes('lipid')) {
        codesUsed.add('KIT-BIO');
      }
      if (cat.includes('thyroid') || name.includes('tsh') || name.includes('vitamin')) {
        codesUsed.add('KIT-THYROID');
      }
      if (cat.includes('serology') || name.includes('dengue') || name.includes('widal') || name.includes('hiv')) {
        codesUsed.add('KIT-SERO');
      }
    });

    const nowTime = new Date().toLocaleTimeString();

    for (const code of codesUsed) {
      const item = itemByCode.get(code);
      if (item && item.currentStock > 0) {
        await prisma.inventoryItemRecord.update({
          where: { id: item.id },
          data: {
            currentStock: { decrement: 1 },
            lastUpdated: nowTime
          }
        });
        deducted.push(`${item.code} (-1)`);
      }
    }

    if (deducted.length > 0) {
      await prisma.inventoryLogRecord.create({
        data: {
          id: `LOG-${Date.now()}-${crypto.randomInt(100, 999)}`,
          tenantId,
          orderNumber,
          patientName,
          action: 'AUTO_DEDUCT',
          details: `Consumed: ${deducted.join(', ')}`,
          timestamp: nowTime
        }
      });
    }

    const updatedItems = await prisma.inventoryItemRecord.findMany({ where: { tenantId }, orderBy: { id: 'asc' } });
    return { deducted, items: updatedItems };
  }

  public async refillStock(tenantId: string, itemId: string, quantity: number) {
    await this.ensureInitialized(tenantId);
    const existing = await prisma.inventoryItemRecord.findFirst({ where: { id: itemId, tenantId } });
    if (!existing) return null;

    const nowTime = new Date().toLocaleTimeString();
    const updated = await prisma.inventoryItemRecord.update({
      where: { id: existing.id },
      data: {
        currentStock: { increment: quantity },
        lastUpdated: nowTime
      }
    });

    await prisma.inventoryLogRecord.create({
      data: {
        id: `LOG-${Date.now()}-${crypto.randomInt(100, 999)}`,
        tenantId,
        orderNumber: 'RESTOCK',
        patientName: 'Lab Store Admin',
        action: 'MANUAL_REFILL',
        details: `Added +${quantity} ${updated.unit} to ${updated.name}`,
        timestamp: nowTime
      }
    });

    return updated;
  }

  public async resetInventory(tenantId: string) {
    await prisma.inventoryLogRecord.deleteMany({ where: { tenantId } });
    await prisma.inventoryItemRecord.deleteMany({ where: { tenantId } });
    this.seededTenants.delete(tenantId);
    const nowTime = new Date().toLocaleTimeString();
    const prefix = tenantId.slice(0, 8);
    await prisma.inventoryItemRecord.createMany({
      data: INITIAL_ITEMS.map((i) => ({
        ...i,
        id: `${prefix}-${i.code.toLowerCase()}`,
        tenantId,
        lastUpdated: nowTime
      })),
      skipDuplicates: true
    });
    this.seededTenants.add(tenantId);
  }
}

export const inventoryService = new InventoryService();
