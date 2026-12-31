interface BranchLocationDto {
  id: number;
  branchId: number;
  address: string;
  city: string;
  mapsUrl: string;
  latitude: string | null;
  longitude: string | null;
  operatingHoursJson: string;
  pickupNotes: string;
}

export interface BranchDto {
  id: number;
  code: string;
  name: string;
  phone: string;
  isActive: boolean;
  location: BranchLocationDto | null;
  usage?: {
    unitCount: number;
    orderCount: number;
    financeCount: number;
  };
}

export interface UnitCategoryDto {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface UnitPricingTierDto {
  id: number;
  unitModelId: number;
  branchId: number | null;
  label: string;
  durationHours: number;
  price: number;
  isActive: boolean;
}

export interface UnitModelDto {
  id: number;
  categoryId: number;
  brand: string;
  name: string;
  storageSpec: string;
  colorDefault: string;
  photoUrl: string | null;
  isActive: boolean;
  category: UnitCategoryDto;
  pricingTiers: UnitPricingTierDto[];
}

export interface UnitDto {
  id: number;
  branchId: number;
  unitModelId: number;
  unitCode: string;
  imei: string | null;
  serialNumber: string | null;
  color: string;
  batteryHealth: number | null;
  conditionNotes: string | null;
  operationalStatus: "available" | "maintenance" | "retired";
  branch: { id: number; code: string; name: string };
  unitModel: {
    id: number;
    brand: string;
    name: string;
    storageSpec: string;
    category: UnitCategoryDto;
  };
}

export interface UnitMaintenanceDto {
  id: number;
  unitId: number;
  title: string;
  notes: string | null;
  startAt: string | Date;
  endAt: string | Date;
  isResolved: boolean;
  unit: {
    id: number;
    unitCode: string;
    branch: { id: number; code?: string; name: string };
    unitModel: { id: number; name: string; storageSpec: string };
  };
}

export interface UnitsOverviewDto {
  branches: BranchDto[];
  categories: UnitCategoryDto[];
  models: UnitModelDto[];
  tiers: UnitPricingTierDto[];
  units: UnitDto[];
  maintenances: UnitMaintenanceDto[];
}
