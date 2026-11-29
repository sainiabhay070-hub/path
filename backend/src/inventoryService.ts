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
  private initialized = false;

  private async ensureInitialized() {
    if (this.initialized) return;
    try {
      const count = await prisma.inventoryItemRecord.count();
      if (count === 0) {
        let seedItems = INITIAL_ITEMS;
        let seedLogs: InventoryLog[] = [];

        if (fs.existsSync(LEGACY_DATA_FILE)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(LEGACY_DATA_FILE, 'utf8'));
            if (Array.isArray(parsed.items) && parsed.items.length > 0) seedItems = parsed.items;
            if (Array.isArray(parsed.logs)) seedLogs = parsed.logs;
          } catch {}
        }

        await prisma.inventoryItemRecord.createMany({ data: seedItems, skipDuplicates: true });
        if (seedLogs.length > 0) {
          await prisma.inventoryLogRecord.createMany({ data: seedLogs.slice(0, 50), skipDuplicates: true });
        }
        console.log('☁️ Inventory catalog & logs synchronized to Neon Cloud PostgreSQL!');
      }
      this.initialized = true;
    } catch (e) {
      console.log('Inventory init note:', e);
    }
  }

  public async getInventory(): Promise<InventoryState> {
    await this.ensureInitialized();
    const [items, logs] = await Promise.all([
      prisma.inventoryItemRecord.findMany({ orderBy: { id: 'asc' } }),
      prisma.inventoryLogRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 50 })
    ]);
    return { items, logs };
  }

  public async deductForOrder(orderNumber: string, patientName: string, testsList: any[]) {
    await this.ensureInitialized();
    const items = await prisma.inventoryItemRecord.findMany();
    const itemById = new Map(items.map((i) => [i.id, i]));
    const deducted: string[] = [];
    const vialsUsed = new Set<string>();
    const kitsUsed = new Set<string>();

    (testsList || []).forEach((t) => {
      const name = String(t.name || '').toLowerCase();
      const vial = String(t.vial || '').toLowerCase();
      const cat = String(t.category || '').toLowerCase();

      if (vial.includes('purple') || name.includes('cbc') || name.includes('hb') || name.includes('hba1c')) {
        vialsUsed.add('inv-1');
      }
      if (vial.includes('yellow') || vial.includes('sst') || vial.includes('red')) {
        vialsUsed.add('inv-2');
      }
      if (vial.includes('grey') || name.includes('glucose') || name.includes('sugar')) {
        vialsUsed.add('inv-3');
      }
      if (vial.includes('cup') || cat.includes('clinical') || name.includes('urine') || name.includes('stool')) {
        vialsUsed.add('inv-7');
      }

      if (cat.includes('hematology') || name.includes('cbc') || name.includes('hb')) {
        kitsUsed.add('inv-4');
      }
      if (cat.includes('biochem') || name.includes('lft') || name.includes('kft') || name.includes('lipid')) {
        kitsUsed.add('inv-5');
      }
      if (cat.includes('thyroid') || name.includes('tsh') || name.includes('vitamin')) {
        kitsUsed.add('inv-6');
      }
      if (cat.includes('serology') || name.includes('dengue') || name.includes('widal') || name.includes('hiv')) {
        kitsUsed.add('inv-8');
      }
    });

    const nowTime = new Date().toLocaleTimeString();
    const allIds = [...vialsUsed, ...kitsUsed];

    for (const id of allIds) {
      const item = itemById.get(id);
      if (item && item.currentStock > 0) {
        await prisma.inventoryItemRecord.update({
          where: { id },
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
          orderNumber,
          patientName,
          action: 'AUTO_DEDUCT',
          details: `Consumed: ${deducted.join(', ')}`,
          timestamp: nowTime
        }
      });
    }

    const updatedItems = await prisma.inventoryItemRecord.findMany({ orderBy: { id: 'asc' } });
    return { deducted, items: updatedItems };
  }

  public async refillStock(itemId: string, quantity: number) {
    await this.ensureInitialized();
    const existing = await prisma.inventoryItemRecord.findUnique({ where: { id: itemId } });
    if (!existing) return null;

    const nowTime = new Date().toLocaleTimeString();
    const updated = await prisma.inventoryItemRecord.update({
      where: { id: itemId },
      data: {
        currentStock: { increment: quantity },
        lastUpdated: nowTime
      }
    });

    await prisma.inventoryLogRecord.create({
      data: {
        id: `LOG-${Date.now()}-${crypto.randomInt(100, 999)}`,
        orderNumber: 'RESTOCK',
        patientName: 'Lab Store Admin',
        action: 'MANUAL_REFILL',
        details: `Added +${quantity} ${updated.unit} to ${updated.name}`,
        timestamp: nowTime
      }
    });

    return updated;
  }

  public async resetInventory() {
    await prisma.inventoryLogRecord.deleteMany({});
    await prisma.inventoryItemRecord.deleteMany({});
    const nowTime = new Date().toLocaleTimeString();
    await prisma.inventoryItemRecord.createMany({
      data: INITIAL_ITEMS.map((i) => ({ ...i, lastUpdated: nowTime }))
    });
  }
}

export const inventoryService = new InventoryService();
