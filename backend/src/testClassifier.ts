export interface ClassifiedTestMeta {
  category: string;
  subCategory: string;
  vial: string;
  price: number;
  tat: string;
  aliases: string;
}

const KNOWN_CODES_SUBCATEGORY: Record<string, { category: string; subCategory: string; vial?: string; price?: number; aliases?: string }> = {
  // Hematology - Counts & Morphology
  CBC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 350, aliases: 'cbc,complete blood count,hemogram,hb,tlc,dlc,plt' },
  'CBC-ESR': { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 400, aliases: 'cbc,cbc esr,complete blood count,hemogram' },
  CBC1: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 350, aliases: 'cbc,cbc profile' },
  CB: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 350, aliases: 'cbc,complete blood count' },
  CHAEM: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 400, aliases: 'chaem,hemogram,complete haemogram,cbc' },
  HEMO: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 400, aliases: 'hemo,hemogram,cbc' },
  HG: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 400, aliases: 'hg,hemogram,cbc' },
  HB: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 100, aliases: 'hb,hgb,haemoglobin,hemoglobin' },
  RBC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'rbc,red blood cell' },
  TRBC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'trbc,rbc,total rbc' },
  TLC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'tlc,wbc,total leukocyte' },
  WBC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'wbc,tlc,white blood cell' },
  DLC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'dlc,differential count' },
  DLC1: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'dlc,differential' },
  TD: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 200, aliases: 'td,tlc,dlc,tlc dlc' },
  PC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 150, aliases: 'pc,plt,platelet' },
  PLT: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 150, aliases: 'plt,pc,platelet' },
  PCV: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'pcv,hct,haematocrit' },
  HCT: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'hct,pcv,hematocrit' },
  MCV: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'mcv,rbc index' },
  MCH: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'mch,rbc index' },
  MCHC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'mchc,rbc index' },
  PDW: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 120, aliases: 'pdw,platelet width' },
  RCC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 200, aliases: 'rcc,retic,reticulocyte' },
  AEC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 180, aliases: 'aec,tec,eosinophil' },
  TEC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 180, aliases: 'tec,aec,eosinophil' },
  ANC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 200, aliases: 'anc,neutrophil' },
  GBP: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'gbp,ps,pbs,blood picture,smear' },
  GBP1: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'gbp,gbp1,blood picture' },
  HGBP: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'hgbp,gbp,blood picture' },
  GNP: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'gnp,gbp,blood picture' },
  PS: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'ps,pbs,gbp,smear' },
  PBS: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'pbs,ps,gbp,smear' },
  MPC: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 250, aliases: 'mpc,hematology' },
  BMA: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Slide / EDTA', price: 1500, aliases: 'bma,bone marrow' },
  CD4: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 1200, aliases: 'cd4,immunity,hiv' },
  CD3: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 1800, aliases: 'cd3,cd4,cd8' },
  LE: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 350, aliases: 'le cell,sle' },
  HGMP: { category: 'Hematology', subCategory: 'Complete Blood & Counts', vial: 'Purple (EDTA)', price: 450, aliases: 'hgmp,hb,tlc,dlc,esr,mp,pc' },

  // Hematology - Coagulation & ESR / Hb Studies
  BT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Capillary', price: 100, aliases: 'bt,bleeding time' },
  CT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Capillary', price: 100, aliases: 'ct,clotting time' },
  CRT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Plain / Glass', price: 150, aliases: 'crt,clot retraction' },
  PT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 300, aliases: 'pt,inr,pt inr,prothrombin' },
  'PT-INR': { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 350, aliases: 'pt,inr,pt inr,prothrombin' },
  PPT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 300, aliases: 'ppt,pt,prothrombin' },
  APTT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 400, aliases: 'aptt,ptt,thromboplastin' },
  PTT: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 400, aliases: 'ptt,aptt' },
  COAG: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 850, aliases: 'coag,coagulation,pt,aptt,bt,ct' },
  BLD: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 800, aliases: 'bld,bp,bleeding profile' },
  BP: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 800, aliases: 'bp,bleeding profile' },
  DDIMER: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 1100, aliases: 'ddimer,d dimer,d-dimer,clot' },
  FBN: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 700, aliases: 'fbn,fibrinogen' },
  ATH: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 1800, aliases: 'ath,antithrombin' },
  PROC: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 2200, aliases: 'proc,protein c' },
  PROS: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 2200, aliases: 'pros,protein s' },
  LUPUS: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Light Blue (Citrate)', price: 1800, aliases: 'lupus,lac,anticoagulant' },
  FACTORV: { category: 'Hematology', subCategory: 'Coagulation & Bleeding', vial: 'Purple (EDTA)', price: 3500, aliases: 'factor v,leiden' },

  ESRW: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 120, aliases: 'esr,esrw,wintrobe' },
  ESRG: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Black (Citrate)', price: 120, aliases: 'esr,esrg,westergren' },
  ESR: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Black (Citrate)', price: 120, aliases: 'esr,sedimentation' },
  G6PD: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 450, aliases: 'g6pd,enzyme' },
  HBE: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 950, aliases: 'hbe,hplc,hb electrophoresis,thalassemia' },
  '721': { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 950, aliases: 'hplc,hb electrophoresis,hemoglobin studies' },
  SCA: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 300, aliases: 'sca,sickle,sickling' },
  SIC: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 250, aliases: 'sic,sickling' },
  FHB: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 650, aliases: 'fhb,foetal hb,fetal hemoglobin' },
  HLA: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 2200, aliases: 'hla,hla b27' },
  HLAB27: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 2400, aliases: 'hlab27,hla b27' },
  HLAPCR: { category: 'Hematology', subCategory: 'Hemoglobin, ESR & Genetics', vial: 'Purple (EDTA)', price: 2800, aliases: 'hlapcr,hla b27 pcr' },

  // Hematology - Blood Grouping
  BG: { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Purple (EDTA)', price: 100, aliases: 'bg,blood group,abo,rh' },
  'BG-RH': { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Purple (EDTA)', price: 150, aliases: 'bg,abo,rh,blood group' },
  RAT: { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Red (Serum)', price: 450, aliases: 'rat,rh antibody' },
  DCT: { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Purple (EDTA)', price: 350, aliases: 'dct,coombs direct' },
  ICT: { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Red (Serum)', price: 400, aliases: 'ict,coombs indirect' },
  'I.C.T': { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Red (Serum)', price: 400, aliases: 'ict,coombs indirect' },
  IND: { category: 'Hematology', subCategory: 'Blood Group & Transfusion', vial: 'Red (Serum)', price: 400, aliases: 'ind,ict,coombs' },

  // Biochemistry - Diabetes & Sugar
  HBA1C: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Purple (EDTA)', price: 450, aliases: 'hba1c,a1c,glycated,glycosylated,3 month sugar' },
  '705': { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Purple (EDTA)', price: 450, aliases: '705,hba1c,glycated' },
  '714': { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Purple (EDTA)', price: 450, aliases: '714,hba1c,glycated' },
  BS: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 80, aliases: 'bs,sugar,blood sugar,glucose' },
  BSF: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 80, aliases: 'bsf,fbs,fasting sugar,blood sugar fasting' },
  FBS: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 80, aliases: 'fbs,bsf,fasting sugar' },
  BSP: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 80, aliases: 'bsp,ppbs,pp sugar,post prandial' },
  PPBS: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 80, aliases: 'ppbs,bsp,pp sugar' },
  BSR: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 70, aliases: 'bsr,rbs,random sugar' },
  RBS: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 70, aliases: 'rbs,bsr,random sugar' },
  GTT: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 300, aliases: 'gtt,ogtt,glucose tolerance' },
  OGTT: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 250, aliases: 'ogtt,gtt' },
  GCT: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride)', price: 180, aliases: 'gct,glucose challenge' },
  DF: { category: 'Biochemistry', subCategory: 'Diabetes & Blood Sugar', vial: 'Grey (Fluoride) + EDTA', price: 650, aliases: 'df,diabetic profile,sugar panel' },

  // Biochemistry - Liver (LFT)
  LFT: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 650, aliases: 'lft,liver,liver function,sgot,sgpt,bilirubin' },
  SB: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 180, aliases: 'sb,bil,bilirubin,jaundice' },
  GOT: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 150, aliases: 'got,sgot,ast,liver' },
  GPT: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 150, aliases: 'gpt,sgpt,alt,liver' },
  ALK: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 180, aliases: 'alk,alp,alkaline phosphatase' },
  GGT: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 300, aliases: 'ggt,gamma gt,liver' },
  SP: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 180, aliases: 'sp,tp,serum protein,total protein' },
  ALB: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 160, aliases: 'alb,albumin,serum albumin' },
  LDH: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 350, aliases: 'ldh,lactate dehydrogenase' },
  CERU: { category: 'Biochemistry', subCategory: 'Liver Function (LFT)', vial: 'Yellow (SST)', price: 900, aliases: 'ceru,ceruloplasmin' },

  // Biochemistry - Kidney (KFT / RFT)
  KFT: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 600, aliases: 'kft,rft,kidney,renal,urea,creatinine' },
  KFT1: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 600, aliases: 'kft,rft,renal profile' },
  REN: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 600, aliases: 'ren,rft,kft,renal profile' },
  BU: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 150, aliases: 'bu,urea,blood urea' },
  BUN: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 180, aliases: 'bun,urea nitrogen' },
  CR: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 180, aliases: 'cr,creat,creatinine,kft,rft' },
  UA: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 200, aliases: 'ua,uric,uric acid,gout' },
  SUA: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 200, aliases: 'sua,ua,uric acid' },
  URIC: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 200, aliases: 'uric,ua,uric acid' },
  EGFR: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow (SST)', price: 250, aliases: 'egfr,gfr,kidney' },
  CC: { category: 'Biochemistry', subCategory: 'Kidney & Renal (KFT / RFT)', vial: 'Yellow + Urine', price: 350, aliases: 'cc,creatinine clearance' },

  // Biochemistry - Lipid Profile
  LIP: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 600, aliases: 'lip,lipid,cholesterol,hdl,ldl,tg' },
  LIP1: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 600, aliases: 'lip1,lipid profile' },
  LIPID: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 600, aliases: 'lipid,lip,cholesterol' },
  ELP: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 950, aliases: 'elp,extended lipid' },
  CH: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 180, aliases: 'ch,chol,cholesterol' },
  HDL: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 220, aliases: 'hdl,good cholesterol' },
  LDL: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 220, aliases: 'ldl,bad cholesterol' },
  VLDL: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 200, aliases: 'vldl,cholesterol' },
  TG: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 200, aliases: 'tg,triglycerides,trigs' },
  TLP: { category: 'Biochemistry', subCategory: 'Lipid & Cholesterol', vial: 'Yellow (SST)', price: 250, aliases: 'tlp,total lipids' },

  // Hormones - Thyroid
  TF: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 450, aliases: 'tf,tft,t3 t4 tsh,thyroid profile' },
  TPF: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 750, aliases: 'tpf,ft3 ft4 tsh,free thyroid' },
  'THY-TOTAL': { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 450, aliases: 'thy,tft,t3 t4 tsh,thyroid' },
  'THY-FREE': { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 750, aliases: 'ft3,ft4,tsh,free thyroid' },
  '717': { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 500, aliases: '717,thyroid clia,tft' },
  T3: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 200, aliases: 't3,thyroid' },
  T4: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 200, aliases: 't4,thyroid' },
  TSH: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 250, aliases: 'tsh,th,thyroid' },
  TH: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 250, aliases: 'th,tsh,thyroid' },
  F3: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 350, aliases: 'f3,ft3,free t3' },
  F4: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 350, aliases: 'f4,ft4,free t4' },
  TPO: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 950, aliases: 'tpo,anti tpo,thyroid antibody' },
  THA: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 1100, aliases: 'tha,thyroid antibodies' },
  ATG: { category: 'Hormones & Endocrinology', subCategory: 'Thyroid Profile', vial: 'Yellow (SST)', price: 950, aliases: 'atg,anti thyroglobulin' },

  // Serology - Quick shortcuts
  DENGU: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 650, aliases: 'dengue,dengu,fever' },
  NS1: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 500, aliases: 'ns1,dengue,dengue ns1' },
  'DENGUE-COMBO': { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 850, aliases: 'dengue,ns1,igg,igm' },
  WIDAL: { category: 'Serology & Immunology', subCategory: 'Tuberculosis, Typhoid & Fever', vial: 'Yellow (SST)', price: 200, aliases: 'widal,wd,typhoid' },
  WD: { category: 'Serology & Immunology', subCategory: 'Tuberculosis, Typhoid & Fever', vial: 'Yellow (SST)', price: 200, aliases: 'wd,widal,typhoid' },
  TYPHO: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 350, aliases: 'typho,typhidot,typhoid' },
  TYPGM: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 350, aliases: 'typgm,typhidot igm,typhoid' },
  TYPIG: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 350, aliases: 'typig,typhidot igg,typhoid' },
  TYPHIDOT: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Yellow (SST)', price: 350, aliases: 'typhidot,typhoid' },
  MP: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 180, aliases: 'mp,malaria,malaria parasite' },
  MPE: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 180, aliases: 'mpe,mp,malaria' },
  MPQ: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 250, aliases: 'mpq,malaria qbc' },
  MPR: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 250, aliases: 'mpr,malaria rapid card' },
  MSL: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 250, aliases: 'msl,malaria card' },
  'MALARIA-AG': { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Purple (EDTA)', price: 250, aliases: 'malaria,mp,antigen' },
  FEVER: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Multiple Vials', price: 850, aliases: 'fever,fever panel,cbc,mp,widal' },
  FEVER1: { category: 'Hematology', subCategory: 'Fever, Malaria & Rapid Panels', vial: 'Multiple Vials', price: 1100, aliases: 'fever1,fever panel' },

  // Clinical Pathology quick shortcuts
  URM: { category: 'Clinical Pathology', subCategory: 'Urine Examination', vial: 'Sterile Cup', price: 150, aliases: 'urm,urine,cue,urine routine,u/e' },
  'URINE-RE': { category: 'Clinical Pathology', subCategory: 'Urine Examination', vial: 'Sterile Cup', price: 150, aliases: 'urine,urm,cue,u/e' },
  UPT: { category: 'Clinical Pathology', subCategory: 'Urine Examination', vial: 'Sterile Cup', price: 100, aliases: 'upt,pn,pregnancy urine' },
  'URINE-ACR': { category: 'Clinical Pathology', subCategory: 'Urine Examination', vial: 'Sterile Cup', price: 450, aliases: 'acr,ualb,microalbumin' },
  ST: { category: 'Clinical Pathology', subCategory: 'Stool & Parasitology', vial: 'Sterile Stool Cup', price: 180, aliases: 'st,stool,stool routine' },
  'STOOL-RE': { category: 'Clinical Pathology', subCategory: 'Stool & Parasitology', vial: 'Sterile Stool Cup', price: 200, aliases: 'stool,st' },
  SEM: { category: 'Clinical Pathology', subCategory: 'Semen & Infertility', vial: 'Sterile Container', price: 350, aliases: 'sem,semen,sperm' },

  // Packages
  'PKG-BASIC': { category: 'Health Packages', subCategory: 'Full Body & Wellness Panels', vial: 'Multiple Vials', price: 1299, aliases: 'pkg,basic package,wellness,full body' },
  'PKG-CARDIAC': { category: 'Health Packages', subCategory: 'Full Body & Wellness Panels', vial: 'Multiple Vials', price: 1599, aliases: 'pkg,cardiac,heart,diabetic package' },
  'PKG-PLATINUM': { category: 'Health Packages', subCategory: 'Full Body & Wellness Panels', vial: 'Multiple Vials', price: 2499, aliases: 'pkg,platinum,senior,full body' }
};

function generateKeywordAliases(code: string, name: string): string {
  const tokens = new Set<string>();
  const cLower = code.trim().toLowerCase();
  const nLower = name.trim().toLowerCase();

  if (cLower) tokens.add(cLower);
  // Strip punctuation version of code (e.g. "I.C.T" -> "ict", "CA19.9" -> "ca199")
  const alnumCode = cLower.replace(/[^a-z0-9]/g, '');
  if (alnumCode && alnumCode !== cLower) tokens.add(alnumCode);

  if (nLower.includes('haemoglobin') || nLower.includes('hemoglobin')) {
    ['hb', 'hgb', 'hemoglobin', 'haemoglobin'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('complete blood') || nLower.includes('haemogram')) {
    ['cbc', 'hemogram', 'complete blood count'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('leucocyte') || nLower.includes('leukocyte') || nLower.includes('wbc')) {
    ['tlc', 'wbc', 'dlc'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('platelet')) {
    ['plt', 'pc', 'platelets'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('e.s.r') || nLower.includes('sedimentation')) tokens.add('esr');
  if (nLower.includes('glycated') || nLower.includes('glycosylated') || nLower.includes('a1c')) {
    ['hba1c', 'a1c', '3 month sugar', 'diabetes'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('blood sugar') || nLower.includes('glucose')) {
    ['sugar', 'glucose', 'bs', 'diabetes'].forEach((t) => tokens.add(t));
    if (nLower.includes('fasting')) ['fbs', 'bsf', 'fasting sugar'].forEach((t) => tokens.add(t));
    if (nLower.includes('p.p') || nLower.includes('post') || nLower.includes('parendial')) ['ppbs', 'bsp', 'pp sugar'].forEach((t) => tokens.add(t));
    if (nLower.includes('random')) ['rbs', 'bsr', 'random sugar'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('bilirubin')) ['sb', 'bilirubin', 'jaundice'].forEach((t) => tokens.add(t));
  if (nLower.includes('s.g.p.t') || nLower.includes('sgpt')) ['sgpt', 'gpt', 'alt', 'lft'].forEach((t) => tokens.add(t));
  if (nLower.includes('s.g.o.t') || nLower.includes('sgot')) ['sgot', 'got', 'ast', 'lft'].forEach((t) => tokens.add(t));
  if (nLower.includes('liver profile') || nLower.includes('lft')) ['lft', 'liver'].forEach((t) => tokens.add(t));
  if (nLower.includes('renal profile') || nLower.includes('kft')) ['kft', 'rft', 'kidney', 'renal'].forEach((t) => tokens.add(t));
  if (nLower.includes('creatinine')) ['cr', 'creatinine', 'kft', 'rft'].forEach((t) => tokens.add(t));
  if (nLower.includes('urea')) ['urea', 'bu', 'bun', 'kft'].forEach((t) => tokens.add(t));
  if (nLower.includes('uric acid')) ['ua', 'sua', 'uric', 'uric acid'].forEach((t) => tokens.add(t));
  if (nLower.includes('cholesterol') || nLower.includes('lipid') || nLower.includes('triglyceride')) {
    ['lipid', 'chol', 'cholesterol'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('thyroid')) ['tft', 'thyroid', 't3', 't4', 'tsh'].forEach((t) => tokens.add(t));
  if (nLower.includes('vitamin d')) ['vit d', 'vitd', 'vitamin d', '25oh'].forEach((t) => tokens.add(t));
  if (nLower.includes('b12')) ['b12', 'vit b12', 'vitamin b12'].forEach((t) => tokens.add(t));
  if (nLower.includes('ferritin')) ['ferritin', 'iron', 'sf'].forEach((t) => tokens.add(t));
  if (nLower.includes('dengue')) ['dengue', 'ns1'].forEach((t) => tokens.add(t));
  if (nLower.includes('widal') || nLower.includes('typhi')) ['widal', 'typhoid', 'typhidot'].forEach((t) => tokens.add(t));
  if (nLower.includes('malaria')) ['mp', 'malaria'].forEach((t) => tokens.add(t));
  if (nLower.includes('hepatitis b') || nLower.includes('australia antigen') || nLower.includes('hbsag')) {
    ['hbsag', 'hbs', 'hbv', 'hep b'].forEach((t) => tokens.add(t));
  }
  if (nLower.includes('hepatitis c') || nLower.includes('hcv')) ['hcv', 'hep c'].forEach((t) => tokens.add(t));
  if (nLower.includes('h.i.v') || nLower.includes('hiv')) ['hiv', 'elisa'].forEach((t) => tokens.add(t));
  if (nLower.includes('v.d.r.l') || nLower.includes('vdrl')) ['vdrl', 'vd', 'syphilis'].forEach((t) => tokens.add(t));
  if (nLower.includes('r.a. factor') || nLower.includes('rheumatoid')) ['ra', 'rf', 'ra factor'].forEach((t) => tokens.add(t));
  if (nLower.includes('c-reactive') || nLower.includes('crp')) ['crp', 'hs crp'].forEach((t) => tokens.add(t));
  if (nLower.includes('urine')) ['urine', 'cue', 'urm'].forEach((t) => tokens.add(t));
  if (nLower.includes('stool')) ['stool', 'st'].forEach((t) => tokens.add(t));
  if (nLower.includes('semen')) ['semen', 'sperm'].forEach((t) => tokens.add(t));
  if (nLower.includes('pregnancy') || nLower.includes('chorionic')) ['upt', 'pn', 'bhcg', 'pregnancy'].forEach((t) => tokens.add(t));
  if (nLower.includes('fine needle') || nLower.includes('fnac') || nLower.includes('f.n.a.c')) ['fnac', 'fna'].forEach((t) => tokens.add(t));
  if (nLower.includes('histopath') || nLower.includes('biopsy')) ['biopsy', 'histo', 'hp'].forEach((t) => tokens.add(t));
  if (nLower.includes('culture') || nLower.includes('sensitiv')) ['culture', 'cs', 'c/s', 'sens'].forEach((t) => tokens.add(t));
  if (nLower.includes('prothrombin')) ['pt', 'inr', 'pt inr'].forEach((t) => tokens.add(t));
  if (nLower.includes('sodium') || nLower.includes('potassium') || nLower.includes('chloride') || nLower.includes('electrolyte')) {
    ['electrolyte', 'na', 'k', 'cl'].forEach((t) => tokens.add(t));
  }

  return Array.from(tokens).join(',');
}

/**
 * Automatically divides any test entry into clinical Category, Subcategory,
 * Sample Vial, Default Price, Turnaround Time, and Short-Form Search Aliases.
 */
export function classifyTestEntry(
  rawCode: string,
  rawName: string,
  sectionHint?: string,
  explicitPrice?: number
): ClassifiedTestMeta {
  const code = rawCode.trim().toUpperCase();
  const name = rawName.trim();
  const nLower = name.toLowerCase();
  const sUpper = (sectionHint || '').toUpperCase();

  // 1. Exact known shortcut map takes priority
  const known = KNOWN_CODES_SUBCATEGORY[code];
  if (known) {
    const autoAliases = generateKeywordAliases(code, name);
    const mergedAliases = Array.from(
      new Set([...(known.aliases || '').split(','), ...autoAliases.split(',')].filter(Boolean))
    ).join(',');
    return {
      category: known.category,
      subCategory: known.subCategory,
      vial: known.vial || 'Yellow (SST)',
      price: explicitPrice && explicitPrice > 0 ? explicitPrice : (known.price || 250),
      tat: 'Same Day',
      aliases: mergedAliases
    };
  }

  // 2. Medical keyword & clinical taxonomy classification
  let category = 'Biochemistry';
  let subCategory = 'General Chemistry';
  let vial = 'Yellow (SST)';
  let price = 300;
  let tat = 'Same Day';

  // Tumor / Cancer Markers
  if (
    /^CA\d|^FPSA$|^PSA$|^CEA$|^AFP$|^TM$|^B2-MGLOB/.test(code) ||
    nLower.includes('cancer') ||
    nLower.includes('tumour') ||
    nLower.includes('tumor') ||
    nLower.includes('cyfra') ||
    nLower.includes('alfa feto')
  ) {
    category = 'Biochemistry';
    subCategory = 'Tumor & Cancer Markers';
    vial = 'Yellow (SST)';
    price = 850;
  }
  // Hormones: Thyroid
  else if (
    nLower.includes('thyroid') ||
    nLower.includes('tsh') ||
    nLower.includes('thyroxine') ||
    nLower.includes('tri-iodothyronine') ||
    nLower.includes('thyroglobulin') ||
    /^TPO$/.test(code)
  ) {
    category = 'Hormones & Endocrinology';
    subCategory = 'Thyroid Profile';
    vial = 'Yellow (SST)';
    price = 450;
  }
  // Hormones: Pregnancy / Antenatal
  else if (
    code === 'DM' ||
    code === 'QUAD' ||
    code === 'QUAR' ||
    code === 'TRIPLE' ||
    /^ANC/.test(code) ||
    code === 'ANT' ||
    nLower.includes('double marker') ||
    nLower.includes('maternal serum') ||
    nLower.includes('ante-natal') ||
    nLower.includes('antenatal') ||
    nLower.includes('triple-test') ||
    nLower.includes('quad test')
  ) {
    category = 'Hormones & Endocrinology';
    subCategory = 'Pregnancy & Antenatal Screen';
    vial = 'Yellow (SST)';
    price = 1800;
  }
  // Hormones: Fertility & Reproductive
  else if (
    ['LH', 'FLP', 'FSH', 'PRO', 'SPL', 'TESTO', 'TEST', 'FTESTO', 'E2', 'SP4', '17SP4', 'AMH', 'SHBG', 'SHB', 'SH', 'BHCG', '720', 'I', '5-ADHT'].includes(code) ||
    nLower.includes('prolactin') ||
    nLower.includes('testosterone') ||
    nLower.includes('testesterone') ||
    nLower.includes('estradiol') ||
    nLower.includes('progesterone') ||
    nLower.includes('progestrone') ||
    nLower.includes('leutinising') ||
    nLower.includes('follicle stimulating') ||
    nLower.includes('mullerian') ||
    nLower.includes('infertility') ||
    nLower.includes('chorionic') ||
    nLower.includes('sex hormone')
  ) {
    category = 'Hormones & Endocrinology';
    subCategory = 'Fertility & Reproductive';
    vial = 'Yellow (SST)';
    price = code === 'AMH' ? 1600 : 550;
  }
  // Hormones: Adrenal / Pituitary / Growth
  else if (
    ['CORTM', 'CORTE', 'PC1', 'DHEA', 'DHEAS', 'ACTH', 'PTH', 'ALDO', 'GT', 'IGF', 'GST'].includes(code) ||
    sUpper.includes('HORMONE') ||
    nLower.includes('cortisol') ||
    nLower.includes('parathyroid') ||
    nLower.includes('aldosterone') ||
    nLower.includes('growth hormone') ||
    nLower.includes('gastrin') ||
    nLower.includes('dehydroepiandrosterone') ||
    nLower.includes('acth')
  ) {
    category = 'Hormones & Endocrinology';
    subCategory = 'Adrenal, Pituitary & Growth';
    vial = 'Yellow (SST)';
    price = 750;
  }
  // Microbiology: Culture & Sensitivity
  else if (
    sUpper.includes('MICROBIOLOGY') ||
    /CNS|STOOLC|BLOODCS|BLOODC|CNSPYO|CULAFB|CAFB|^CS$|^UCS$|^BD$|^STOOL$|^KP$|^KO$|^PSE$|^ASPP$|^ECO$|^PM$/.test(code) ||
    nLower.includes('culture') ||
    nLower.includes('sensitiv')
  ) {
    category = 'Microbiology';
    subCategory = 'Culture & Sensitivity';
    vial = 'Sterile Culture Bottle / Swab';
    price = 550;
    tat = '48-72 Hours';
  }
  // Microbiology / Bacteriology: Stains, AFB, Fungal
  else if (
    sUpper.includes('BACTERIOLOGY') ||
    ['AFB', 'AFBS', 'UAFB', 'PAFB', 'PCFB', 'PUSAFB', 'FAFB', 'E.AFB', 'GRAMSTAIN', 'PUS ST', 'FA', 'FAN', 'FUNGUS', 'BAS', '203', '204', '205', '206'].includes(code) ||
    nLower.includes('a.f.b') ||
    nLower.includes('afb') ||
    nLower.includes('gram stain') ||
    nLower.includes('gram`s') ||
    nLower.includes('fungal') ||
    nLower.includes('fungus') ||
    nLower.includes('fangal') ||
    nLower.includes('scraping')
  ) {
    category = 'Microbiology';
    subCategory = 'Stains, AFB & Fungal';
    vial = 'Sterile Cup / Slide';
    price = 300;
  }
  // Histopathology & Cytology: FNAC & Pap
  else if (
    /^FN|^FNA|^F$|^PAP$|^086$/.test(code) ||
    nLower.includes('fine needle') ||
    nLower.includes('fnac') ||
    nLower.includes('pap`s') ||
    nLower.includes('papanicolaou')
  ) {
    category = 'Histopathology & Cytology';
    subCategory = 'FNAC & Pap Smear';
    vial = 'Fixed Slide';
    price = 650;
    tat = '24-48 Hours';
  }
  // Histopathology: Biopsy & Tissue
  else if (
    sUpper.includes('HISTO') ||
    sUpper.includes('CYTOLOGY') ||
    ['HIS', 'HISTO', 'HYSTO', 'HISTOB', 'PB', 'EC', 'HP', 'PRI', 'TISSU HIST', 'APP', 'APPEN', 'RNL', 'TONG', 'UTERUS', 'GALLB.', 'GBSTONE', 'GBS', 'BREAST', 'BREAST H.P', 'BR', 'LUAT', 'CYST HISTO', 'HPS', 'PILONIDAL', 'P011', 'BREASTCAN.', 'STONEANA'].includes(code) ||
    nLower.includes('histopath') ||
    nLower.includes('biopsy') ||
    nLower.includes('hysterectomy') ||
    nLower.includes('gall bladder') ||
    nLower.includes('appendix') ||
    nLower.includes('pilonidal') ||
    nLower.includes('papilloma') ||
    nLower.includes('stone analysis')
  ) {
    category = 'Histopathology & Cytology';
    subCategory = 'Biopsy & Tissue Pathology';
    vial = 'Formalin Container';
    price = 1200;
    tat = '3-5 Days';
  }
  // Clinical Pathology: Semen & Infertility
  else if (
    sUpper.includes('SEMEN') ||
    ['SEM', 'S.F', 'PCT', 'PCTT', 'FERT', 'VHG'].includes(code) ||
    nLower.includes('semen') ||
    nLower.includes('coital') ||
    nLower.includes('ferning') ||
    nLower.includes('vaginal smear')
  ) {
    category = 'Clinical Pathology';
    subCategory = 'Semen & Infertility';
    vial = 'Sterile Container';
    price = 350;
  }
  // Clinical Pathology: Stool & Parasitology
  else if (
    sUpper.includes('STOOL') ||
    sUpper.includes('PARASITOLOGY') ||
    ['ST', 'STO', 'STOO', 'SR', 'HD', 'STV', 'E.H', 'AMO', '502', 'HYDATID', 'ECHINOIGG', 'LT'].includes(code) ||
    nLower.includes('stool') ||
    nLower.includes('entamoeba') ||
    nLower.includes('taenia') ||
    nLower.includes('echinococcus') ||
    nLower.includes('hydatid') ||
    nLower.includes('cholera')
  ) {
    category = 'Clinical Pathology';
    subCategory = 'Stool & Parasitology';
    vial = 'Sterile Stool Cup';
    price = 250;
  }
  // Clinical Pathology: Urine Examination
  else if (
    sUpper.includes('URINE') ||
    ['URM', 'UBBP', 'KETONE', 'UPT', 'PN', 'UF', 'PP', 'UHB', 'UP', 'ULB', 'UALBUMIN', 'UALB', 'MALB', 'UMA', 'UU', '24HRS.UREA', 'U.PHOS', 'UPP', 'UC', 'UC1', 'RUC', 'O32U', 'UCRT', '24CRT', 'UCR', 'CCT', 'UPROTEIN', '24HR.PROTE', '24UALBUMIN', '24URIC', 'UUA', '24HRSNA', 'URINA', 'URINENA', '24HRSK', 'URINEK', 'UOXA', 'BJP', 'CORTISOL', 'META', '715', 'Osmo', 'OSMO', 'SERUMOSMO', 'PH', 'GRAM'].includes(code) ||
    nLower.includes('urine') ||
    nLower.includes('urinary') ||
    nLower.includes('microalbumin') ||
    nLower.includes('bence jones') ||
    nLower.includes('metanephrine')
  ) {
    category = 'Clinical Pathology';
    subCategory = 'Urine Examination';
    vial = 'Sterile Urine Cup';
    price = nLower.includes('24 hr') || nLower.includes('24hr') ? 450 : 200;
  }
  // Clinical Pathology: Cytology / Malignant Fluids
  else if (
    ['ACT', 'FM', 'PFM', 'PCM', 'UM', 'UCYT', 'UMALIGNANT', 'MALIGNANT', 'MCELLS', 'CYSTO', 'SPUTUMR/M'].includes(code) ||
    nLower.includes('malignant') ||
    nLower.includes('sputum routine') ||
    nLower.includes('cystocytosis')
  ) {
    category = 'Clinical Pathology';
    subCategory = 'Body Fluid & Sputum';
    vial = 'Sterile Container';
    price = 450;
  }
  // Serology: Viral Hepatitis / HIV / STD
  else if (
    /^HIV|^HCV|^HBS|^HBE|^HBC|^HBV|^HAV|^HEV|^AA$|^WB$|^VD$|^VDRL$|^TPHA$/.test(code) ||
    nLower.includes('hepatitis') ||
    nLower.includes('hep') && nLower.includes('virus') ||
    nLower.includes('australia antigen') ||
    nLower.includes('hiv') ||
    nLower.includes('vdrl') ||
    nLower.includes('pallidum') ||
    nLower.includes('western blot')
  ) {
    category = 'Serology & Immunology';
    subCategory = 'Viral Hepatitis & HIV / STD';
    vial = 'Red (Serum)';
    price = nLower.includes('viral load') || nLower.includes('rna') || nLower.includes('dna') || nLower.includes('genotyp') ? 2800 : 450;
  }
  // Serology: TORCH & Viral
  else if (
    /^TOR|^CMV|^TOXO|^RUB|^HSV|^VARI|^ROTA|^P\.VIRUS|^HPIG/.test(code) ||
    nLower.includes('torch') ||
    nLower.includes('cytomegalo') ||
    nLower.includes('toxoplasma') ||
    nLower.includes('rubella') ||
    nLower.includes('herpes') ||
    nLower.includes('varicella') ||
    nLower.includes('parvovirus') ||
    nLower.includes('pylori')
  ) {
    category = 'Serology & Immunology';
    subCategory = 'TORCH & Viral Antibodies';
    vial = 'Yellow (SST)';
    price = 650;
  }
  // Serology: TB, Typhoid & Tropical
  else if (
    /^TB|^MYCO|^MX|^LEPTO|^SCRUB|^CHIK|^TYPH/.test(code) ||
    ['507', 'ATB', 'ALD'].includes(code) ||
    nLower.includes('tuberculosis') ||
    nLower.includes('mycobacterium') ||
    nLower.includes('mantoux') ||
    nLower.includes('quantiferon') ||
    nLower.includes('leptospira') ||
    nLower.includes('scrub typhus') ||
    nLower.includes('chikungunya') ||
    nLower.includes('kala azar')
  ) {
    category = 'Serology & Immunology';
    subCategory = 'Tuberculosis, Typhoid & Fever';
    vial = 'Yellow (SST)';
    price = nLower.includes('quantiferon') || nLower.includes('pcr') ? 2200 : 500;
  }
  // Serology: Autoimmune & Arthritis
  else if (
    ['ANA', 'DNA', 'ANA-IFA', 'ANTIDNA', 'RAF', 'RAFQ', 'RAFQ1', 'CRP', 'CRPQ', 'HS-CRP', 'ASO', 'ASOQ', 'CCP', 'ANTICCP', 'ANCA', 'PANCA', 'ASMA', 'AMA', 'LKM', 'SCL70', 'ANTIRO', 'ANTILA', 'CENTAB', 'RNP', 'SM', 'AHA', 'ENA', 'CARDIOIGG', 'CARDIOIGM', 'CARDIOIGA', 'APLG', 'APLA', 'APLM', 'APL-M', 'B2GPIGM', 'B2GPIGG', 'CD', 'TTG', 'ENDOIGA', 'ASA', 'ARTP', 'GTS'].includes(code) ||
    nLower.includes('antinuclear') ||
    nLower.includes('anti-nuclear') ||
    nLower.includes('anti dna') ||
    nLower.includes('citrullinated') ||
    nLower.includes('c-reactive') ||
    nLower.includes('aso') ||
    nLower.includes('r.a. factor') ||
    nLower.includes('cardiolipin') ||
    nLower.includes('phospholipid') ||
    nLower.includes('coeliac') ||
    nLower.includes('transglutaminase') ||
    nLower.includes('endomysial') ||
    nLower.includes('anca') ||
    nLower.includes('smith') ||
    nLower.includes('centromere') ||
    nLower.includes('arthritis') ||
    nLower.includes('sperm antibody')
  ) {
    category = 'Serology & Immunology';
    subCategory = 'Autoimmune & Arthritis';
    vial = 'Yellow (SST)';
    price = 750;
  }
  // Serology: Immunoglobulins, Allergy & Karyotype
  else if (
    ['IGE', 'IGM', 'IGG', 'IGA', 'C3', 'C4', 'ALF', 'IL6', 'KARYO', 'FTP', 'PCR'].includes(code) ||
    sUpper.includes('IMMUNOLOGY') ||
    nLower.includes('immunoglob') ||
    nLower.includes('complement') ||
    nLower.includes('allergy') ||
    nLower.includes('interleukin') ||
    nLower.includes('karyotype')
  ) {
    category = 'Serology & Immunology';
    subCategory = 'Immunoglobulins & Allergy';
    vial = 'Yellow (SST)';
    price = 950;
  }
  // Biochemistry: Body Fluids
  else if (
    sUpper.includes('CYTO BIOCHEMICAL') ||
    ['PFE', 'SPF', 'AS', 'PCF', 'CSF', 'CSFPRO', 'SYF', 'PF', 'CSFD', 'FE', 'SAAG'].includes(code) ||
    nLower.includes('pleural fluid') ||
    nLower.includes('cerebro') ||
    nLower.includes('ascitic') ||
    nLower.includes('synovial') ||
    nLower.includes('pericardial') ||
    nLower.includes('fluid examination')
  ) {
    category = 'Biochemistry';
    subCategory = 'Body Fluids (Biochemical)';
    vial = 'Sterile Fluid Tube';
    price = 450;
  }
  // Biochemistry: Cardiac & Enzymes
  else if (
    ['CPK', 'CKMB', 'TROI', 'TRO', 'BNP', 'PROBNP', 'SA', 'SL', 'SEI', 'AP', 'ADA', 'SC', 'SLL', 'ACE', 'HCL', 'CP', 'ECG'].includes(code) ||
    nLower.includes('troponin') ||
    nLower.includes('natriuretic') ||
    nLower.includes('ck - mb') ||
    nLower.includes('ckmb') ||
    nLower.includes('amylase') ||
    nLower.includes('lipase') ||
    nLower.includes('adenosine') ||
    nLower.includes('cholinesterase') ||
    nLower.includes('acid phosphatase') ||
    nLower.includes('cardiac') ||
    nLower.includes('electrocardiogram') ||
    nLower.includes('angiotensin')
  ) {
    category = 'Biochemistry';
    subCategory = 'Cardiac & Enzymes';
    vial = 'Yellow (SST)';
    price = 650;
  }
  // Biochemistry: Electrolytes, Iron & Minerals
  else if (
    ['NA', 'K', 'CL', 'SBH', 'SPE', 'SCL', 'IC', 'SPP', 'I.PO4', 'MAG', 'SI', 'TIBC', 'IS', 'TRA', 'TRANSFERIN', 'SF', 'IRON F', 'AP1', 'SLI', 'LEAD', 'AMMONIA', 'BONEP', 'BGA', 'SAE', 'SLE'].includes(code) ||
    nLower.includes('sodium') ||
    nLower.includes('potassium') ||
    nLower.includes('chloride') ||
    nLower.includes('bicarbonate') ||
    nLower.includes('electrolyte') ||
    nLower.includes('calcium') ||
    nLower.includes('phosphorus') ||
    nLower.includes('magnesium') ||
    nLower.includes('iron') ||
    nLower.includes('ferritin') ||
    nLower.includes('transferrin') ||
    nLower.includes('t.i.b.c') ||
    nLower.includes('lithium') ||
    nLower.includes('lead') ||
    nLower.includes('ammonia') ||
    nLower.includes('blood gas') ||
    nLower.includes('bone profile') ||
    nLower.includes('anaemia profile')
  ) {
    category = 'Biochemistry';
    subCategory = 'Electrolytes, Iron & Minerals';
    vial = 'Yellow (SST)';
    price = 400;
  }
  // Biochemistry: Vitamins & Therapeutic Drugs
  else if (
    ['VIT.D', 'VIT125', 'B12', 'V12', 'S.FOLIC', 'VITAMINC', 'VIT.A', 'CARB', 'PHNT', 'VALP', 'SPHN', 'SHE', 'PROTELC', 'C-PEP', 'SN', 'SNF', 'SNP', 'SNPP'].includes(code) ||
    nLower.includes('vitamin') ||
    nLower.includes('folic') ||
    nLower.includes('folate') ||
    nLower.includes('carbamazepine') ||
    nLower.includes('phenytoin') ||
    nLower.includes('valproic') ||
    nLower.includes('phenobarbitone') ||
    nLower.includes('insulin') ||
    nLower.includes('c-peptide') ||
    nLower.includes('homocysteine') ||
    nLower.includes('electrophoresis')
  ) {
    category = 'Biochemistry';
    subCategory = 'Vitamins, Insulin & Drugs';
    vial = 'Yellow (SST)';
    price = 750;
  }
  // Biochemistry: Diabetes & Blood Sugar (for newly uploaded PDF tests)
  else if (
    nLower.includes('blood sugar') ||
    nLower.includes('glucose') ||
    nLower.includes('glycated') ||
    nLower.includes('glycosylated') ||
    nLower.includes('hba1c') ||
    nLower.includes('tolerance test') ||
    /\b(fbs|ppbs|rbs|ogtt)\b/i.test(nLower)
  ) {
    category = 'Biochemistry';
    subCategory = 'Diabetes & Blood Sugar';
    vial = nLower.includes('a1c') || nLower.includes('glycat') ? 'Purple (EDTA)' : 'Grey (Fluoride)';
    price = nLower.includes('a1c') || nLower.includes('glycat') ? 450 : 120;
  }
  // Biochemistry: Kidney & Renal
  else if (
    nLower.includes('creatinine') ||
    nLower.includes('urea') ||
    nLower.includes('uric acid') ||
    nLower.includes('renal') ||
    nLower.includes('kidney') ||
    /\b(kft|rft|bun|egfr)\b/i.test(nLower)
  ) {
    category = 'Biochemistry';
    subCategory = 'Kidney & Renal (KFT / RFT)';
    vial = 'Yellow (SST)';
    price = 350;
  }
  // Biochemistry: Liver Function
  else if (
    nLower.includes('bilirubin') ||
    nLower.includes('sgot') ||
    nLower.includes('sgpt') ||
    nLower.includes('phosphatase') ||
    nLower.includes('liver') ||
    /\b(lft|ast|alt|ggt)\b/i.test(nLower)
  ) {
    category = 'Biochemistry';
    subCategory = 'Liver Function (LFT)';
    vial = 'Yellow (SST)';
    price = 450;
  }
  // Biochemistry: Lipid & Cholesterol
  else if (
    nLower.includes('cholesterol') ||
    nLower.includes('lipid') ||
    nLower.includes('triglyceride') ||
    /\b(hdl|ldl|vldl)\b/i.test(nLower)
  ) {
    category = 'Biochemistry';
    subCategory = 'Lipid & Cholesterol';
    vial = 'Yellow (SST)';
    price = 550;
  }
  // Clinical Pathology: Microalbumin
  else if (code === 'MA' || nLower.includes('micro albumin') || nLower.includes('microalbumin')) {
    category = 'Clinical Pathology';
    subCategory = 'Urine Examination';
    vial = 'Sterile Urine Cup';
    price = 350;
  }
  // Hematology: Fever, Malaria & Rapid Panels (including combined MPW)
  else if (
    code === 'MPW' ||
    nLower.includes('malaria') ||
    nLower.includes('dengue') ||
    (nLower.includes('platelet') && nLower.includes('widal'))
  ) {
    category = 'Hematology';
    subCategory = 'Fever, Malaria & Rapid Panels';
    vial = 'Purple (EDTA)';
    price = 500;
  }
  // Health Packages & General Panels
  else if (
    ['GT1', 'GT2', 'RE', 'REE', 'NJP', 'PRI'].includes(code) ||
    sUpper.includes('PATHOLOGY REPORT') ||
    nLower.includes('health checkup') ||
    nLower.includes('health care') ||
    nLower.includes('package') ||
    nLower.includes('routine') ||
    nLower.includes('rotine')
  ) {
    category = 'Health Packages';
    subCategory = 'Full Body & Wellness Panels';
    vial = 'Multiple Vials';
    price = 999;
  }
  // Fallback using PDF Section Hint
  else if (sUpper.includes('HAEMATOLOGY') || sUpper.includes('HEMATOLOGY')) {
    category = 'Hematology';
    subCategory = 'Complete Blood & Counts';
    vial = 'Purple (EDTA)';
    price = 250;
  } else if (sUpper.includes('SEROLOGY')) {
    category = 'Serology & Immunology';
    subCategory = 'Tuberculosis, Typhoid & Fever';
    vial = 'Yellow (SST)';
    price = 350;
  } else if (sUpper.includes('SPECIAL')) {
    category = 'Biochemistry';
    subCategory = 'Special & Electrolytes';
    vial = 'Yellow (SST)';
    price = 600;
  }

  return {
    category,
    subCategory,
    vial,
    price: explicitPrice && explicitPrice > 0 ? explicitPrice : price,
    tat,
    aliases: generateKeywordAliases(code, name)
  };
}
