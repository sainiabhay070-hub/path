export interface CanonicalTestDef {
  id: string;
  name: string;
  code: string;
  category: string;
  price: number;
  vial: string;
}

export const DIAGNOSTIC_TEST_CATALOG: CanonicalTestDef[] = [
  { id: 'hem-1', name: 'Complete Blood Count (CBC + ESR)', code: 'CBC-ESR', category: 'Hematology', price: 400, vial: 'Purple (EDTA)' },
  { id: 'hem-2', name: 'Hemoglobin (Hb) Only', code: 'HB', category: 'Hematology', price: 100, vial: 'Purple (EDTA)' },
  { id: 'hem-3', name: 'Platelet Count (Automated + Smear)', code: 'PLT', category: 'Hematology', price: 150, vial: 'Purple (EDTA)' },
  { id: 'hem-4', name: 'Erythrocyte Sedimentation Rate (ESR)', code: 'ESR', category: 'Hematology', price: 120, vial: 'Black (Citrate)' },
  { id: 'hem-5', name: 'Prothrombin Time with INR (PT/INR)', code: 'PT-INR', category: 'Hematology', price: 350, vial: 'Light Blue (Citrate)' },
  { id: 'hem-6', name: 'Blood Grouping & Rh Factor (ABO-Rh)', code: 'BG-RH', category: 'Hematology', price: 150, vial: 'Purple (EDTA)' },
  { id: 'hem-7', name: 'Peripheral Blood Smear Examination (PBS)', code: 'PBS', category: 'Hematology', price: 250, vial: 'Purple (EDTA)' },

  { id: 'bio-1', name: 'Liver Function Test (LFT - 11 Parameters)', code: 'LFT', category: 'Biochemistry', price: 650, vial: 'Yellow (SST)' },
  { id: 'bio-2', name: 'Kidney Function Test (KFT / RFT with Urea & Creatinine)', code: 'KFT', category: 'Biochemistry', price: 600, vial: 'Yellow (SST)' },
  { id: 'bio-3', name: 'Lipid Profile (Cholesterol, HDL, LDL, VLDL, Triglycerides)', code: 'LIPID', category: 'Biochemistry', price: 600, vial: 'Yellow (SST)' },
  { id: 'bio-4', name: 'Serum Electrolytes (Sodium, Potassium, Chloride)', code: 'ELEC', category: 'Biochemistry', price: 450, vial: 'Yellow (SST)' },
  { id: 'bio-5', name: 'Serum Uric Acid', code: 'URIC', category: 'Biochemistry', price: 200, vial: 'Yellow (SST)' },
  { id: 'bio-6', name: 'Serum Calcium & Phosphorus', code: 'CA-PHOS', category: 'Biochemistry', price: 350, vial: 'Yellow (SST)' },
  { id: 'bio-7', name: 'Serum Amylase & Lipase (Pancreas)', code: 'AMY-LIP', category: 'Biochemistry', price: 750, vial: 'Yellow (SST)' },

  { id: 'dia-1', name: 'Blood Glucose Fasting (FBS)', code: 'FBS', category: 'Diabetic Care', price: 80, vial: 'Grey (Fluoride)' },
  { id: 'dia-2', name: 'Blood Glucose Post-Prandial (PPBS)', code: 'PPBS', category: 'Diabetic Care', price: 80, vial: 'Grey (Fluoride)' },
  { id: 'dia-3', name: 'Blood Glucose Random (RBS)', code: 'RBS', category: 'Diabetic Care', price: 70, vial: 'Grey (Fluoride)' },
  { id: 'dia-4', name: 'HbA1c (Glycated Hemoglobin - 3 Months Avg)', code: 'HBA1C', category: 'Diabetic Care', price: 450, vial: 'Purple (EDTA)' },
  { id: 'dia-5', name: 'Oral Glucose Tolerance Test (OGTT)', code: 'OGTT', category: 'Diabetic Care', price: 250, vial: 'Grey (Fluoride)' },

  { id: 'thy-1', name: 'Thyroid Profile Total (T3, T4, TSH)', code: 'THY-TOTAL', category: 'Thyroid & Hormones', price: 450, vial: 'Yellow (SST)' },
  { id: 'thy-2', name: 'Thyroid Profile Free (FT3, FT4, TSH)', code: 'THY-FREE', category: 'Thyroid & Hormones', price: 750, vial: 'Yellow (SST)' },
  { id: 'thy-3', name: 'TSH (Ultra-sensitive 3rd Generation)', code: 'TSH', category: 'Thyroid & Hormones', price: 250, vial: 'Yellow (SST)' },
  { id: 'thy-4', name: 'Vitamin D (25-Hydroxy Total)', code: 'VIT-D', category: 'Thyroid & Hormones', price: 900, vial: 'Yellow (SST)' },
  { id: 'thy-5', name: 'Vitamin B12 (Cyanocobalamin)', code: 'VIT-B12', category: 'Thyroid & Hormones', price: 750, vial: 'Yellow (SST)' },
  { id: 'thy-6', name: 'Beta HCG (Quantitative Pregnancy)', code: 'BHCG', category: 'Thyroid & Hormones', price: 550, vial: 'Yellow (SST)' },

  { id: 'ser-1', name: 'Dengue NS1 Antigen + IgG/IgM Antibody Combo', code: 'DENGUE-COMBO', category: 'Serology & Infections', price: 850, vial: 'Yellow (SST)' },
  { id: 'ser-2', name: 'Widal Slide / Tube Agglutination (Typhoid)', code: 'WIDAL', category: 'Serology & Infections', price: 200, vial: 'Yellow (SST)' },
  { id: 'ser-3', name: 'Malaria Antigen Rapid Card Test (Pv / Pf)', code: 'MALARIA-AG', category: 'Serology & Infections', price: 250, vial: 'Purple (EDTA)' },
  { id: 'ser-4', name: 'Typhidot Rapid Test (IgM & IgG for Salmonella)', code: 'TYPHIDOT', category: 'Serology & Infections', price: 350, vial: 'Yellow (SST)' },
  { id: 'ser-5', name: 'C-Reactive Protein (CRP - Quantitative Turbidimetry)', code: 'CRP', category: 'Serology & Infections', price: 350, vial: 'Yellow (SST)' },
  { id: 'ser-6', name: 'Rheumatoid Factor (RA Factor)', code: 'RA-FACTOR', category: 'Serology & Infections', price: 300, vial: 'Yellow (SST)' },
  { id: 'ser-7', name: 'HIV 1 & 2 Rapid Screening (4th Gen ELISA/Card)', code: 'HIV', category: 'Serology & Infections', price: 350, vial: 'Red (Serum)' },
  { id: 'ser-8', name: 'HBsAg (Hepatitis B Surface Antigen)', code: 'HBSAG', category: 'Serology & Infections', price: 300, vial: 'Red (Serum)' },
  { id: 'ser-9', name: 'HCV (Hepatitis C Virus Antibody)', code: 'HCV', category: 'Serology & Infections', price: 400, vial: 'Red (Serum)' },

  { id: 'uri-1', name: 'Complete Urine Routine & Microscopic Exam (CUE)', code: 'URINE-RE', category: 'Clinical Pathology', price: 150, vial: 'Sterile Cup' },
  { id: 'uri-2', name: 'Urine Pregnancy Test (UPT Rapid)', code: 'UPT', category: 'Clinical Pathology', price: 100, vial: 'Sterile Cup' },
  { id: 'uri-3', name: 'Urine Microalbumin / Creatinine Ratio (ACR)', code: 'URINE-ACR', category: 'Clinical Pathology', price: 450, vial: 'Sterile Cup' },
  { id: 'uri-4', name: 'Stool Routine & Occult Blood Test', code: 'STOOL-RE', category: 'Clinical Pathology', price: 200, vial: 'Sterile Stool Cup' },

  { id: 'pkg-1', name: 'Basic Wellness Checkup (CBC + FBS + LFT + KFT + Urine)', code: 'PKG-BASIC', category: 'Health Packages', price: 1299, vial: 'Multiple Vials' },
  { id: 'pkg-2', name: 'Executive Heart & Diabetic Care (CBC + HbA1c + Lipid + KFT + Sugar)', code: 'PKG-CARDIAC', category: 'Health Packages', price: 1599, vial: 'Multiple Vials' },
  { id: 'pkg-3', name: 'Senior Citizen Platinum Care (CBC + LFT + KFT + Lipid + Thyroid + Vit D + B12)', code: 'PKG-PLATINUM', category: 'Health Packages', price: 2499, vial: 'Multiple Vials' }
];

const TEST_BY_ID = new Map(DIAGNOSTIC_TEST_CATALOG.map((t) => [t.id, t]));
const TEST_BY_CODE = new Map(DIAGNOSTIC_TEST_CATALOG.map((t) => [t.code.toUpperCase(), t]));

export function resolveCanonicalTests(requestedTests: any[]): CanonicalTestDef[] {
  if (!Array.isArray(requestedTests)) return [];
  const seen = new Set<string>();
  const resolved: CanonicalTestDef[] = [];

  for (const item of requestedTests) {
    if (!item || typeof item !== 'object') continue;
    const idKey = typeof item.id === 'string' ? item.id.trim() : '';
    const codeKey = typeof item.code === 'string' ? item.code.trim().toUpperCase() : '';
    const match = TEST_BY_ID.get(idKey) || TEST_BY_CODE.get(codeKey);
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      resolved.push(match);
    }
  }
  return resolved;
}
