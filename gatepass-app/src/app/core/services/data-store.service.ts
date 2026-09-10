import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  Approval,
  AppUser,
  AssetCategory,
  Department,
  CompanyCar,
  Employee,
  GatePass,
  GatePassStatus,
  GatePassType,
  IdType,
  MileageEvent,
  Supplier,
  UserRole,
  Vehicle,
  VehicleStatus,
  VehicleType,
  Visitor,
  VisitStatus,
} from '../models';

/**
 * In-memory data store seeded with realistic demo data.
 *
 * This is the single source of truth while `environment.useMockData` is true.
 * Each collection is exposed as a writable signal so components react in
 * real time (mirrors how Firestore `collectionData` observables would behave).
 *
 * To switch to Firestore: replace the read/write helpers below with AngularFire
 * `collectionData` / `addDoc` / `updateDoc` calls — the component-facing API
 * (signals + mutation methods) can stay identical.
 */
@Injectable({ providedIn: 'root' })
export class DataStoreService {
  readonly users = signal<AppUser[]>([]);
  readonly departments = signal<Department[]>([]);
  readonly visitors = signal<Visitor[]>([]);
  readonly approvals = signal<Approval[]>([]);
  readonly vehicles = signal<Vehicle[]>([]);
  readonly employees = signal<Employee[]>([]);
  readonly companyCars = signal<CompanyCar[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly gatePasses = signal<GatePass[]>([]);

  constructor() {
    this.seedDepartments();
    this.seedEmployees();
    if (environment.useMockData) {
      this.seedWithoutReferenceData();
    }
  }

  /** Generate a pseudo-unique id (Firestore-style). */
  newId(prefix = 'id'): string {
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
  }

  private daysAgo(days: number, hour = 9): Date {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(hour, Math.floor(Math.random() * 59), 0, 0);
    return d;
  }

  private hoursAgo(hours: number): Date {
    const d = new Date();
    d.setHours(d.getHours() - hours);
    return d;
  }

  private seed(): void {
    this.seedWithoutReferenceData();
  }

  private seedWithoutReferenceData(): void {
    this.seedUsers();
    this.seedSuppliers();
    this.seedVisitorsAndApprovals();
    this.seedVehicles();
    this.seedCompanyCars();
    this.seedGatePasses();
  }

  private seedDepartments(): void {
    this.departments.set([
      { id: 'dept_proc', name: 'Procurement', code: 'PROC', active: true, createdAt: this.daysAgo(365) },
      { id: 'dept_fin', name: 'Finance', code: 'FIN', active: true, createdAt: this.daysAgo(365) },
      { id: 'dept_hr', name: 'Human Resources', code: 'HR', active: true, createdAt: this.daysAgo(365) },
      { id: 'dept_ict', name: 'ICT', code: 'ICT', active: true, createdAt: this.daysAgo(365) },
      { id: 'dept_ops', name: 'Operations', code: 'OPS', active: true, createdAt: this.daysAgo(365) },
      { id: 'dept_wh', name: 'Warehouse', code: 'WH', active: true, createdAt: this.daysAgo(365) },
    ]);
  }

  private seedUsers(): void {
    this.users.set([
      {
        uid: 'u_security',
        orgId: 'demo-org',
        fullName: 'James Mwangi',
        email: 'security@acmelogistics.com',
        role: UserRole.SecurityOfficer,
        phone: '+254700111222',
        active: true,
        createdAt: this.daysAgo(120),
      },
      {
        uid: 'u_department',
        orgId: 'demo-org',
        fullName: 'Aisha Hassan',
        email: 'dept@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Procurement',
        phone: '+254700333444',
        active: true,
        createdAt: this.daysAgo(110),
      },
      {
        uid: 'u_procurement',
        orgId: 'demo-org',
        fullName: 'Aisha Hassan',
        email: 'procurement@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Procurement',
        phone: '+254700333445',
        active: true,
        createdAt: this.daysAgo(109),
      },
      {
        uid: 'u_finance',
        orgId: 'demo-org',
        fullName: 'Daniel Kipchoge',
        email: 'finance@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Finance',
        phone: '+254700333446',
        active: true,
        createdAt: this.daysAgo(108),
      },
      {
        uid: 'u_hr',
        orgId: 'demo-org',
        fullName: 'Mary Achieng',
        email: 'hr@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Human Resources',
        phone: '+254700333447',
        active: true,
        createdAt: this.daysAgo(107),
      },
      {
        uid: 'u_ict',
        orgId: 'demo-org',
        fullName: 'Brian Mutua',
        email: 'ict@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'ICT',
        phone: '+254700333448',
        active: true,
        createdAt: this.daysAgo(106),
      },
      {
        uid: 'u_operations',
        orgId: 'demo-org',
        fullName: 'Faith Njeri',
        email: 'operations@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Operations',
        phone: '+254700333449',
        active: true,
        createdAt: this.daysAgo(105),
      },
      {
        uid: 'u_warehouse',
        orgId: 'demo-org',
        fullName: 'Samuel Barasa',
        email: 'warehouse@acmelogistics.com',
        role: UserRole.DepartmentOfficer,
        department: 'Warehouse',
        phone: '+254700333450',
        active: true,
        createdAt: this.daysAgo(104),
      },
      {
        uid: 'u_supervisor',
        orgId: 'demo-org',
        fullName: 'Peter Otieno',
        email: 'supervisor@acmelogistics.com',
        role: UserRole.SecuritySupervisor,
        phone: '+254700555666',
        active: true,
        createdAt: this.daysAgo(200),
      },
      {
        uid: 'u_admin',
        orgId: 'demo-org',
        fullName: 'Hamisi Amani',
        email: 'admin@acmelogistics.com',
        role: UserRole.ITAdministrator,
        phone: '+254700777888',
        active: true,
        createdAt: this.daysAgo(300),
      },
      {
        uid: 'u_management',
        orgId: 'demo-org',
        fullName: 'Grace Wanjiru',
        email: 'management@acmelogistics.com',
        role: UserRole.Management,
        phone: '+254700999000',
        active: true,
        createdAt: this.daysAgo(280),
      },
    ]);
  }

  private seedEmployees(): void {
    this.employees.set([
      { id: 'e1', name: 'Aisha Hassan', department: 'Procurement', extension: '101', mobile: '+254712000101', email: 'aisha.hassan@acmelogistics.com', approvalAuthority: true, title: 'Procurement Lead' },
      { id: 'e2', name: 'Daniel Kipchoge', department: 'Finance', extension: '102', mobile: '+254712000102', email: 'daniel.k@acmelogistics.com', approvalAuthority: true, title: 'Finance Manager' },
      { id: 'e3', name: 'Mary Achieng', department: 'Human Resources', extension: '103', mobile: '+254712000103', email: 'mary.a@acmelogistics.com', approvalAuthority: true, title: 'HR Officer' },
      { id: 'e4', name: 'Brian Mutua', department: 'ICT', extension: '104', mobile: '+254712000104', email: 'brian.m@acmelogistics.com', approvalAuthority: false, title: 'Systems Engineer' },
      { id: 'e5', name: 'Faith Njeri', department: 'Operations', extension: '105', mobile: '+254712000105', email: 'faith.n@acmelogistics.com', approvalAuthority: true, title: 'Operations Manager' },
      { id: 'e6', name: 'Samuel Barasa', department: 'Warehouse', extension: '106', mobile: '+254712000106', email: 'samuel.b@acmelogistics.com', approvalAuthority: true, title: 'Warehouse Supervisor' },
      { id: 'e7', name: 'Lydia Wambui', department: 'Procurement', extension: '107', mobile: '+254712000107', email: 'lydia.w@acmelogistics.com', approvalAuthority: false, title: 'Procurement Assistant' },
    ]);
  }

  private seedSuppliers(): void {
    this.suppliers.set([
      { id: 's1', name: 'ABC Suppliers', contactPerson: 'John Kamau', phone: '+254722111000', email: 'sales@abcsuppliers.co.ke', totalVisits: 67, lastVisit: this.daysAgo(1) },
      { id: 's2', name: 'XYZ Logistics', contactPerson: 'Sarah Lee', phone: '+254722222000', email: 'ops@xyzlogistics.com', totalVisits: 54, lastVisit: this.daysAgo(2) },
      { id: 's3', name: 'Pan Africa Hardware', contactPerson: 'Musa Ali', phone: '+254722333000', email: 'info@pahardware.co.ke', totalVisits: 38, lastVisit: this.daysAgo(4) },
      { id: 's4', name: 'Coastal Stationers', contactPerson: 'Halima Said', phone: '+254722444000', email: 'orders@coastalstationers.co.ke', totalVisits: 21, lastVisit: this.daysAgo(9) },
    ]);
  }

  private seedVisitorsAndApprovals(): void {
    const visitors: Visitor[] = [
      {
        id: 'v1', fullName: 'John Kamau', idType: IdType.NationalId, idNumber: '23456789',
        company: 'ABC Suppliers', phone: '+254733111222', purpose: 'Delivery of office supplies',
        department: 'Procurement', personVisited: 'Aisha Hassan', status: VisitStatus.Approved,
        vehiclePlate: 'KDP 192V', badgeNumber: 'VB-1001', checkInTime: this.hoursAgo(2),
        registeredBy: 'James Mwangi', createdAt: this.hoursAgo(2),
      },
      {
        id: 'v2', fullName: 'Sarah Lee', idType: IdType.Passport, idNumber: 'A1234567',
        company: 'XYZ Logistics', phone: '+254733333444', purpose: 'Contract discussion',
        department: 'Finance', personVisited: 'Daniel Kipchoge', status: VisitStatus.Pending,
        registeredBy: 'James Mwangi', createdAt: this.hoursAgo(1),
      },
      {
        id: 'v3', fullName: 'Musa Ali', idType: IdType.NationalId, idNumber: '34567890',
        company: 'Pan Africa Hardware', phone: '+254733555666', purpose: 'Equipment maintenance',
        department: 'ICT', personVisited: 'Brian Mutua', status: VisitStatus.Pending,
        registeredBy: 'James Mwangi', createdAt: this.hoursAgo(1),
      },
      {
        id: 'v4', fullName: 'Halima Said', idType: IdType.NationalId, idNumber: '45678901',
        company: 'Coastal Stationers', phone: '+254733777888', purpose: 'Job interview',
        department: 'Human Resources', personVisited: 'Mary Achieng', status: VisitStatus.CheckedOut,
        badgeNumber: 'VB-0998', checkInTime: this.daysAgo(0, 8), checkOutTime: this.hoursAgo(3),
        registeredBy: 'James Mwangi', createdAt: this.daysAgo(0, 8),
      },
      {
        id: 'v5', fullName: 'Robert Otieno', idType: IdType.NationalId, idNumber: '56789012',
        company: 'Self', phone: '+254733999000', purpose: 'Personal meeting',
        department: 'Operations', personVisited: 'Faith Njeri', status: VisitStatus.Rejected,
        registeredBy: 'James Mwangi', createdAt: this.daysAgo(1),
      },
      {
        id: 'v6', fullName: 'Nancy Wairimu', idType: IdType.NationalId, idNumber: '67890123',
        company: 'ABC Suppliers', phone: '+254734111222', purpose: 'Invoice follow-up',
        department: 'Procurement', personVisited: 'Aisha Hassan', status: VisitStatus.Approved,
        vehiclePlate: 'KDA 334Y', badgeNumber: 'VB-1002', checkInTime: this.hoursAgo(4),
        registeredBy: 'James Mwangi', createdAt: this.hoursAgo(4),
      },
      {
        id: 'v7', fullName: 'David Mwende', idType: IdType.NationalId, idNumber: '78901234',
        company: 'XYZ Logistics', phone: '+254734333444', purpose: 'Goods collection',
        department: 'Warehouse', personVisited: 'Samuel Barasa', status: VisitStatus.CheckedOut,
        badgeNumber: 'VB-0995', checkInTime: this.daysAgo(2, 10), checkOutTime: this.daysAgo(2, 13),
        registeredBy: 'James Mwangi', createdAt: this.daysAgo(2, 10),
      },
    ];
    this.visitors.set(visitors);

    const approvals: Approval[] = [
      { id: 'a1', visitorId: 'v1', visitorName: 'John Kamau', department: 'Procurement', personVisited: 'Aisha Hassan', purpose: 'Delivery of office supplies', decision: VisitStatus.Approved, approvingOfficer: 'Aisha Hassan', decisionTime: this.hoursAgo(2), requestedAt: this.hoursAgo(2), remarks: 'Expected delivery' },
      { id: 'a2', visitorId: 'v2', visitorName: 'Sarah Lee', department: 'Finance', personVisited: 'Daniel Kipchoge', purpose: 'Contract discussion', decision: VisitStatus.Pending, requestedAt: this.hoursAgo(1) },
      { id: 'a3', visitorId: 'v3', visitorName: 'Musa Ali', department: 'ICT', personVisited: 'Brian Mutua', purpose: 'Equipment maintenance', decision: VisitStatus.Pending, requestedAt: this.hoursAgo(1) },
      { id: 'a4', visitorId: 'v4', visitorName: 'Halima Said', department: 'Human Resources', personVisited: 'Mary Achieng', purpose: 'Job interview', decision: VisitStatus.Approved, approvingOfficer: 'Mary Achieng', decisionTime: this.daysAgo(0, 8), requestedAt: this.daysAgo(0, 8) },
      { id: 'a5', visitorId: 'v5', visitorName: 'Robert Otieno', department: 'Operations', personVisited: 'Faith Njeri', purpose: 'Personal meeting', decision: VisitStatus.Rejected, approvingOfficer: 'Faith Njeri', decisionTime: this.daysAgo(1), requestedAt: this.daysAgo(1), remarks: 'No prior appointment' },
      { id: 'a6', visitorId: 'v6', visitorName: 'Nancy Wairimu', department: 'Procurement', personVisited: 'Aisha Hassan', purpose: 'Invoice follow-up', decision: VisitStatus.Approved, approvingOfficer: 'Aisha Hassan', decisionTime: this.hoursAgo(4), requestedAt: this.hoursAgo(4) },
    ];
    this.approvals.set(approvals);
  }

  private seedVehicles(): void {
    const vehicles: Vehicle[] = [
      { id: 'veh1', plateNumber: 'KDP 192V', type: VehicleType.Truck, make: 'Isuzu', color: 'White', ownerOrCompany: 'ABC Suppliers', driverName: 'John Kamau', driverPhone: '+254733111222', purpose: 'Delivery of office supplies', status: VehicleStatus.Inside, entryTime: this.hoursAgo(2), registeredBy: 'James Mwangi', createdAt: this.hoursAgo(2) },
      { id: 'veh2', plateNumber: 'KDA 334Y', type: VehicleType.Van, make: 'Toyota', color: 'Silver', ownerOrCompany: 'ABC Suppliers', driverName: 'Nancy Wairimu', driverPhone: '+254734111222', purpose: 'Invoice follow-up', status: VehicleStatus.Inside, entryTime: this.hoursAgo(4), registeredBy: 'James Mwangi', createdAt: this.hoursAgo(4) },
      { id: 'veh3', plateNumber: 'KCY 221M', type: VehicleType.Car, make: 'Mazda', color: 'Black', ownerOrCompany: 'XYZ Logistics', driverName: 'David Mwende', purpose: 'Goods collection', status: VehicleStatus.Exited, entryTime: this.daysAgo(2, 10), exitTime: this.daysAgo(2, 13), registeredBy: 'James Mwangi', createdAt: this.daysAgo(2, 10) },
      { id: 'veh4', plateNumber: 'KBM 778P', type: VehicleType.Motorcycle, make: 'Bajaj', color: 'Red', ownerOrCompany: 'Self', driverName: 'Robert Otieno', purpose: 'Personal meeting', status: VehicleStatus.Exited, entryTime: this.daysAgo(1, 11), exitTime: this.daysAgo(1, 12), registeredBy: 'James Mwangi', createdAt: this.daysAgo(1, 11) },
    ];

    // Historical movements to power the Vehicle Frequency Report (BRD §6).
    const history: Array<{ plate: string; company: string; type: VehicleType; driver: string; count: number }> = [
      { plate: 'KDP 192V', company: 'ABC Suppliers', type: VehicleType.Truck, driver: 'John Kamau', count: 143 },
      { plate: 'KDA 334Y', company: 'ABC Suppliers', type: VehicleType.Van, driver: 'Nancy Wairimu', count: 117 },
      { plate: 'KCY 221M', company: 'XYZ Logistics', type: VehicleType.Car, driver: 'David Mwende', count: 102 },
      { plate: 'KBZ 905T', company: 'Pan Africa Hardware', type: VehicleType.Truck, driver: 'Musa Ali', count: 61 },
    ];

    let counter = 100;
    for (const h of history) {
      const total = h.count;
      const monthCount = Math.min(total, h.plate === 'KDP 192V' ? 18 : Math.round(total / 8));
      for (let i = 0; i < total; i++) {
        const withinMonth = i < monthCount;
        const dayOffset = withinMonth
          ? Math.floor(Math.random() * 27) + 1
          : Math.floor(Math.random() * 330) + 30;
        const entry = this.daysAgo(dayOffset, 8 + (i % 8));
        const exit = new Date(entry.getTime() + (1 + Math.floor(Math.random() * 4)) * 3600000);
        vehicles.push({
          id: `vehh_${counter++}`,
          plateNumber: h.plate,
          type: h.type,
          ownerOrCompany: h.company,
          driverName: h.driver,
          purpose: 'Supplier delivery',
          status: VehicleStatus.Exited,
          entryTime: entry,
          exitTime: exit,
          registeredBy: 'James Mwangi',
          createdAt: entry,
        });
      }
    }

    this.vehicles.set(vehicles);
  }

  private seedCompanyCars(): void {
    this.companyCars.set([
      {
        id: 'cc1',
        plateNumber: 'KDA 100D',
        make: 'Toyota',
        model: 'Hilux',
        department: 'Operations',
        lastOdometerKm: 45230,
        active: true,
      },
      {
        id: 'cc2',
        plateNumber: 'KDB 220X',
        make: 'Nissan',
        model: 'Navara',
        department: 'Procurement',
        lastOdometerKm: 78120,
        active: true,
      },
      {
        id: 'cc3',
        plateNumber: 'KDC 445M',
        make: 'Isuzu',
        model: 'D-Max',
        department: 'Warehouse',
        lastOdometerKm: 120450,
        active: true,
      },
    ]);
  }

  private seedGatePasses(): void {
    const entryTime = this.hoursAgo(2);
    this.gatePasses.set([
      {
        id: 'gp1', passNumber: 'GP-V-1001', type: GatePassType.Visitor, holderName: 'John Kamau',
        referenceId: 'v1', department: 'Procurement', authorizedBy: 'Aisha Hassan',
        status: GatePassStatus.Active, issuedAt: entryTime,
        validUntil: new Date(new Date().setHours(18, 0, 0, 0)),
      },
      {
        id: 'gp2', passNumber: 'GP-CC-2001', type: GatePassType.CompanyCar, holderName: 'Faith Njeri',
        referenceId: 'cc1', plateNumber: 'KDA 100D', driverName: 'Faith Njeri',
        department: 'Operations', destination: 'Supplier site — Industrial Area',
        authorizedBy: 'Peter Otieno', status: GatePassStatus.Active, issuedAt: entryTime,
        mileageLogs: [
          {
            id: 'ml1',
            event: MileageEvent.Entry,
            odometerKm: 45230,
            recordedAt: entryTime,
            recordedBy: 'James Mwangi',
          },
        ],
      },
      {
        id: 'gp5', passNumber: 'GP-E-1002', type: GatePassType.Employee, holderName: 'Brian Mutua',
        referenceId: 'e4', department: 'ICT', destination: 'Client office — Westlands',
        authorizedBy: 'Hamisi Amani', status: GatePassStatus.Active, issuedAt: this.hoursAgo(3),
      },
      {
        id: 'gp3', passNumber: 'GP-A-3001', type: GatePassType.Asset, holderName: 'Brian Mutua',
        department: 'ICT', authorizedBy: 'Hamisi Amani', status: GatePassStatus.Active,
        issuedAt: this.hoursAgo(5),
        assets: [
          { id: 'as1', name: 'Dell Latitude 5440', category: AssetCategory.Laptop, serialNumber: 'DL5440-99213', companyOwned: true, description: 'Engineer field laptop' },
          { id: 'as2', name: 'HP LaserJet Pro', category: AssetCategory.Printer, serialNumber: 'HPLJ-77120', companyOwned: true },
        ],
      },
      {
        id: 'gp4', passNumber: 'GP-A-3002', type: GatePassType.Asset, holderName: 'David Mwende',
        authorizedBy: 'Samuel Barasa', status: GatePassStatus.Returned, issuedAt: this.daysAgo(2, 10),
        returnedAt: this.daysAgo(2, 13),
        assets: [
          { id: 'as3', name: 'Projector Epson EB-X06', category: AssetCategory.Equipment, serialNumber: 'EPX06-3321', companyOwned: false, description: 'Borrowed for client demo' },
        ],
      },
      {
        id: 'gp6', passNumber: 'GP-CC-2002', type: GatePassType.CompanyCar, holderName: 'Daniel Kipchoge',
        referenceId: 'cc2', plateNumber: 'KDB 220X', driverName: 'Daniel Kipchoge',
        department: 'Finance', authorizedBy: 'Peter Otieno', status: GatePassStatus.Returned,
        issuedAt: this.daysAgo(1, 8), returnedAt: this.daysAgo(1, 17),
        mileageLogs: [
          {
            id: 'ml2',
            event: MileageEvent.Entry,
            odometerKm: 78010,
            recordedAt: this.daysAgo(1, 8),
            recordedBy: 'James Mwangi',
          },
          {
            id: 'ml3',
            event: MileageEvent.Exit,
            odometerKm: 78120,
            recordedAt: this.daysAgo(1, 17),
            recordedBy: 'James Mwangi',
            tripKm: 110,
          },
        ],
      },
    ]);
  }
}
