import React, { createContext, useContext, useState, useEffect } from 'react'

export type Priority = 'Urgent' | 'High' | 'Medium' | 'Low'
export type RepairStatus = 'Submitted' | 'Assigned' | 'In Progress' | 'Awaiting Parts' | 'Completed' | 'Verified'
export type RepairCategory = 'Electrical' | 'Plumbing' | 'HVAC' | 'Furniture' | 'IT / AV' | 'Structural'

export type UserRole = 'admin' | 'technician' | 'staff'

export interface UserProfile {
  id: string
  name: string
  email: string
  role: UserRole
  roleTitle: string
  department: string
  avatar: string
}

export interface RepairActivity {
  id: string
  timestamp: string
  actorName: string
  action: string
  note?: string
}

export interface RepairRequest {
  id: string
  title: string
  description: string
  assetId?: string
  assetName: string
  location: string
  building: string
  room: string
  category: RepairCategory
  priority: Priority
  status: RepairStatus
  reportedBy: string
  reporterEmail: string
  assignedTechnicianId?: string
  assignedTechnicianName?: string
  estimatedHours?: number
  partsUsed?: string[]
  createdAt: string
  updatedAt: string
  activities: RepairActivity[]
}

export interface SchoolAsset {
  id: string
  assetTag: string
  name: string
  category: string
  location: string
  building: string
  room: string
  status: 'Operational' | 'Needs Repair' | 'In Maintenance' | 'Decommissioned'
  serialNumber: string
  purchaseDate: string
  warrantyExpiry: string
  lastServiced: string
}

export interface InventoryItem {
  id: string
  sku: string
  name: string
  category: string
  quantity: number
  minThreshold: number
  unit: string
  shelfLocation: string
  unitCost: number
}

export interface Technician {
  id: string
  name: string
  email: string
  specialty: string
  phone: string
  activeJobsCount: number
  status: 'On Duty' | 'Dispatched' | 'Off Duty'
  completedJobsTotal: number
}

export interface ToastNotice {
  id: string
  title: string
  description?: string
  type: 'success' | 'info' | 'warning' | 'error'
}

interface AppContextType {
  currentUser: UserProfile
  setCurrentUserRole: (role: UserRole) => void
  repairs: RepairRequest[]
  assets: SchoolAsset[]
  inventory: InventoryItem[]
  technicians: Technician[]
  toasts: ToastNotice[]
  addToast: (toast: Omit<ToastNotice, 'id'>) => void
  removeToast: (id: string) => void
  createRepair: (data: Omit<RepairRequest, 'id' | 'createdAt' | 'updatedAt' | 'activities'>) => string
  updateRepairStatus: (repairId: string, status: RepairStatus, note?: string) => void
  assignTechnician: (repairId: string, technicianId: string) => void
  createAsset: (asset: Omit<SchoolAsset, 'id' | 'assetTag'>) => void
  updateAssetStatus: (assetId: string, status: SchoolAsset['status']) => void
  adjustInventoryQuantity: (itemId: string, delta: number) => void
  createInventoryItem: (item: Omit<InventoryItem, 'id' | 'sku'>) => void
  resetToDefaultData: () => void
}

const PRESET_USERS: Record<UserRole, UserProfile> = {
  admin: {
    id: 'usr_admin_1',
    name: 'Dr. Marcus Vance',
    email: 'm.vance@campus.edu',
    role: 'admin',
    roleTitle: 'Director of Campus Operations',
    department: 'Facilities & Plant Management',
    avatar: 'MV',
  },
  technician: {
    id: 'usr_tech_1',
    name: 'Alex Rivera',
    email: 'a.rivera@campus.edu',
    role: 'technician',
    roleTitle: 'Lead Campus Electrician & Tech',
    department: 'Building Trades Team',
    avatar: 'AR',
  },
  staff: {
    id: 'usr_staff_1',
    name: 'Sarah Jenkins',
    email: 's.jenkins@campus.edu',
    role: 'staff',
    roleTitle: 'Head of Science Department',
    department: 'Academic Faculty (Science)',
    avatar: 'SJ',
  },
}

const INITIAL_TECHNICIANS: Technician[] = [
  {
    id: 'tech_1',
    name: 'Alex Rivera',
    email: 'a.rivera@campus.edu',
    specialty: 'Electrical & AV Systems',
    phone: '+1 (555) 234-8901',
    activeJobsCount: 2,
    status: 'On Duty',
    completedJobsTotal: 48,
  },
  {
    id: 'tech_2',
    name: 'Ebenezer Osei',
    email: 'e.osei@campus.edu',
    specialty: 'Plumbing & Hydraulic Lines',
    phone: '+1 (555) 234-8902',
    activeJobsCount: 1,
    status: 'On Duty',
    completedJobsTotal: 34,
  },
  {
    id: 'tech_3',
    name: 'David Kim',
    email: 'd.kim@campus.edu',
    specialty: 'HVAC & Refrigeration',
    phone: '+1 (555) 234-8903',
    activeJobsCount: 2,
    status: 'Dispatched',
    completedJobsTotal: 52,
  },
  {
    id: 'tech_4',
    name: 'Maria Santos',
    email: 'm.santos@campus.edu',
    specialty: 'General Carpentry & Structural',
    phone: '+1 (555) 234-8904',
    activeJobsCount: 0,
    status: 'Off Duty',
    completedJobsTotal: 29,
  },
]

const INITIAL_REPAIRS: RepairRequest[] = [
  {
    id: 'REP-000142',
    title: 'Ceiling mounted 4K projector flickering during lectures',
    description: 'During physics lectures the projector lamp flashes intermittently then disconnects HDMI feed. Needs bulb and ballast check.',
    assetId: 'ast_1',
    assetName: 'Epson Pro Ceiling Projector',
    location: 'Block B · Room 204',
    building: 'Block B',
    room: 'Room 204',
    category: 'IT / AV',
    priority: 'Urgent',
    status: 'In Progress',
    reportedBy: 'Sarah Jenkins',
    reporterEmail: 's.jenkins@campus.edu',
    assignedTechnicianId: 'tech_1',
    assignedTechnicianName: 'Alex Rivera',
    estimatedHours: 2.5,
    partsUsed: ['HDMI 4K Cable 5m'],
    createdAt: '2026-10-21 08:30',
    updatedAt: '2026-10-22 14:15',
    activities: [
      { id: 'act_1', timestamp: '2026-10-21 08:30', actorName: 'Sarah Jenkins', action: 'Reported problem with projector flicker' },
      { id: 'act_2', timestamp: '2026-10-21 09:15', actorName: 'Dr. Marcus Vance', action: 'Triage reviewed and assigned to Alex Rivera', note: 'Priority escalated due to scheduled midterm exams.' },
      { id: 'act_3', timestamp: '2026-10-22 14:15', actorName: 'Alex Rivera', action: 'Status moved to In Progress', note: 'Inspecting cable ducting and replacement lamp.' },
    ],
  },
  {
    id: 'REP-000141',
    title: 'Main classroom LED lighting ballast buzzing loudly',
    description: 'Tubes flickering at the back of the classroom, making loud hum and causing eye strain for students.',
    assetId: 'ast_2',
    assetName: 'Fluorescent Light Fixture Array',
    location: 'Block A · Room 112',
    building: 'Block A',
    room: 'Room 112',
    category: 'Electrical',
    priority: 'High',
    status: 'Assigned',
    reportedBy: 'Mark Henderson',
    reporterEmail: 'm.henderson@campus.edu',
    assignedTechnicianId: 'tech_1',
    assignedTechnicianName: 'Alex Rivera',
    estimatedHours: 1.5,
    createdAt: '2026-10-22 10:10',
    updatedAt: '2026-10-22 11:00',
    activities: [
      { id: 'act_4', timestamp: '2026-10-22 10:10', actorName: 'Mark Henderson', action: 'Created maintenance report' },
      { id: 'act_5', timestamp: '2026-10-22 11:00', actorName: 'Dr. Marcus Vance', action: 'Assigned to Alex Rivera' },
    ],
  },
  {
    id: 'REP-000140',
    title: 'Science Lab 2 Chemical Fume Hood low airflow warning',
    description: 'Digital display warning light amber; air velocity sensor indicates below 80 FPM safe exhaust threshold.',
    assetId: 'ast_4',
    assetName: 'Thermo Fisher Fume Hood Model 30',
    location: 'Science Complex · Lab 2',
    building: 'Science Complex',
    room: 'Lab 2',
    category: 'HVAC',
    priority: 'Urgent',
    status: 'In Progress',
    reportedBy: 'Sarah Jenkins',
    reporterEmail: 's.jenkins@campus.edu',
    assignedTechnicianId: 'tech_3',
    assignedTechnicianName: 'David Kim',
    estimatedHours: 4.0,
    createdAt: '2026-10-22 07:45',
    updatedAt: '2026-10-22 09:20',
    activities: [
      { id: 'act_6', timestamp: '2026-10-22 07:45', actorName: 'Sarah Jenkins', action: 'Emergency fault ticket submitted' },
      { id: 'act_7', timestamp: '2026-10-22 08:00', actorName: 'Dr. Marcus Vance', action: 'Urgent dispatch to David Kim' },
      { id: 'act_8', timestamp: '2026-10-22 09:20', actorName: 'David Kim', action: 'Inspecting roof exhaust blower motor' },
    ],
  },
  {
    id: 'REP-000139',
    title: 'Study desks loose joints and broken edging',
    description: 'Four wooden study desks have wobbling metal leg brackets and splintered laminate edging.',
    assetId: 'ast_3',
    assetName: 'Library Solid Oak Study Carrels (Set 4)',
    location: 'Main Library · Level 2',
    building: 'Main Library',
    room: 'Level 2 Reading Hall',
    category: 'Furniture',
    priority: 'Low',
    status: 'Awaiting Parts',
    reportedBy: 'Clara Oswald',
    reporterEmail: 'c.oswald@campus.edu',
    assignedTechnicianId: 'tech_4',
    assignedTechnicianName: 'Maria Santos',
    estimatedHours: 2.0,
    createdAt: '2026-10-20 11:20',
    updatedAt: '2026-10-21 16:00',
    activities: [
      { id: 'act_9', timestamp: '2026-10-20 11:20', actorName: 'Clara Oswald', action: 'Reported furniture wear' },
      { id: 'act_10', timestamp: '2026-10-21 16:00', actorName: 'Maria Santos', action: 'Awaiting arrival of heavy duty corner brackets' },
    ],
  },
  {
    id: 'REP-000138',
    title: 'Cafeteria dual sink hot water supply valve leaking',
    description: 'Continuous water drip beneath dishwashing station, filling bucket every 30 minutes.',
    location: 'Student Dining Hall · Kitchen',
    building: 'Student Dining Hall',
    room: 'Main Kitchen Dish Pit',
    category: 'Plumbing',
    priority: 'High',
    status: 'In Progress',
    assetName: 'Commercial Dual Pot Sink',
    reportedBy: 'Chef Gordon Ramirez',
    reporterEmail: 'g.ramirez@campus.edu',
    assignedTechnicianId: 'tech_2',
    assignedTechnicianName: 'Ebenezer Osei',
    estimatedHours: 1.0,
    createdAt: '2026-10-22 13:00',
    updatedAt: '2026-10-22 14:10',
    activities: [
      { id: 'act_11', timestamp: '2026-10-22 13:00', actorName: 'Chef Gordon Ramirez', action: 'Reported plumbing leak' },
      { id: 'act_12', timestamp: '2026-10-22 14:10', actorName: 'Ebenezer Osei', action: 'Shut off isolation valve; replacing compression gasket' },
    ],
  },
  {
    id: 'REP-000137',
    title: 'Ceiling fan high speed vibration resolved',
    description: 'Blade imbalance caused heavy wobbling. Balanced blades and tightened anchoring bolts.',
    assetId: 'ast_5',
    assetName: 'Industrial 56-inch Ceiling Fan',
    location: 'Science Lab 1',
    building: 'Science Complex',
    room: 'Lab 1',
    category: 'Electrical',
    priority: 'Medium',
    status: 'Completed',
    reportedBy: 'Sarah Jenkins',
    reporterEmail: 's.jenkins@campus.edu',
    assignedTechnicianId: 'tech_1',
    assignedTechnicianName: 'Alex Rivera',
    estimatedHours: 1.0,
    partsUsed: ['Balancing Weights Kit'],
    createdAt: '2026-10-19 09:00',
    updatedAt: '2026-10-20 11:30',
    activities: [
      { id: 'act_13', timestamp: '2026-10-19 09:00', actorName: 'Sarah Jenkins', action: 'Reported vibration noise' },
      { id: 'act_14', timestamp: '2026-10-20 11:30', actorName: 'Alex Rivera', action: 'Work completed, fan tested at all speeds' },
    ],
  },
  {
    id: 'REP-000136',
    title: 'Front Entrance security gate hydraulic arm fluid topped up',
    description: 'Door was slamming hard against frame. Regulated hydraulic dampener valves and verified latch.',
    location: 'Admin Building · Main Entrance',
    building: 'Admin Building',
    room: 'Main Foyer',
    category: 'Structural',
    priority: 'Medium',
    status: 'Verified',
    assetName: 'Commercial Hydraulic Closer',
    reportedBy: 'Reception Desk',
    reporterEmail: 'reception@campus.edu',
    assignedTechnicianId: 'tech_4',
    assignedTechnicianName: 'Maria Santos',
    createdAt: '2026-10-18 14:00',
    updatedAt: '2026-10-19 16:30',
    activities: [
      { id: 'act_15', timestamp: '2026-10-18 14:00', actorName: 'Reception Desk', action: 'Ticket submitted' },
      { id: 'act_16', timestamp: '2026-10-19 15:00', actorName: 'Maria Santos', action: 'Repaired and dampener adjusted' },
      { id: 'act_17', timestamp: '2026-10-19 16:30', actorName: 'Dr. Marcus Vance', action: 'Inspected and verified closed' },
    ],
  },
]

const INITIAL_ASSETS: SchoolAsset[] = [
  {
    id: 'ast_1',
    assetTag: 'AST-AV-2024-001',
    name: 'Epson Pro Ceiling Projector 5000L',
    category: 'IT / AV',
    location: 'Block B · Room 204',
    building: 'Block B',
    room: 'Room 204',
    status: 'Needs Repair',
    serialNumber: 'EP-5000-88231',
    purchaseDate: '2024-03-15',
    warrantyExpiry: '2027-03-15',
    lastServiced: '2026-05-10',
  },
  {
    id: 'ast_2',
    assetTag: 'AST-EL-2023-089',
    name: 'Fluorescent Light Fixture Array',
    category: 'Electrical',
    location: 'Block A · Room 112',
    building: 'Block A',
    room: 'Room 112',
    status: 'In Maintenance',
    serialNumber: 'FL-T8-9901',
    purchaseDate: '2023-01-20',
    warrantyExpiry: '2026-01-20',
    lastServiced: '2026-10-01',
  },
  {
    id: 'ast_3',
    assetTag: 'AST-FN-2022-045',
    name: 'Library Solid Oak Study Carrels (Set 4)',
    category: 'Furniture',
    location: 'Main Library · Level 2',
    building: 'Main Library',
    room: 'Level 2 Reading Hall',
    status: 'Needs Repair',
    serialNumber: 'LIB-DESK-4X',
    purchaseDate: '2022-08-11',
    warrantyExpiry: '2027-08-11',
    lastServiced: '2025-11-14',
  },
  {
    id: 'ast_4',
    assetTag: 'AST-HV-2023-012',
    name: 'Thermo Fisher Fume Hood Model 30',
    category: 'HVAC',
    location: 'Science Complex · Lab 2',
    building: 'Science Complex',
    room: 'Lab 2',
    status: 'Needs Repair',
    serialNumber: 'TF-FH30-5541',
    purchaseDate: '2023-05-19',
    warrantyExpiry: '2028-05-19',
    lastServiced: '2026-08-22',
  },
  {
    id: 'ast_5',
    assetTag: 'AST-EL-2021-018',
    name: 'Industrial 56-inch Ceiling Fan',
    category: 'Electrical',
    location: 'Science Lab 1',
    building: 'Science Complex',
    room: 'Lab 1',
    status: 'Operational',
    serialNumber: 'IND-FAN-112',
    purchaseDate: '2021-09-02',
    warrantyExpiry: '2026-09-02',
    lastServiced: '2026-10-20',
  },
  {
    id: 'ast_6',
    assetTag: 'AST-PL-2024-033',
    name: 'Commercial Dual Pot Sink & Grease Trap',
    category: 'Plumbing',
    location: 'Student Dining Hall · Kitchen',
    building: 'Student Dining Hall',
    room: 'Kitchen Dish Pit',
    status: 'In Maintenance',
    serialNumber: 'CDP-2024-GT',
    purchaseDate: '2024-01-10',
    warrantyExpiry: '2029-01-10',
    lastServiced: '2026-10-22',
  },
  {
    id: 'ast_7',
    assetTag: 'AST-HV-2022-004',
    name: 'Carrier 10-Ton Rooftop Chiller Unit',
    category: 'HVAC',
    location: 'Gymnasium & Auditorium Roof',
    building: 'Sports Complex',
    room: 'Roof Plant 1',
    status: 'Operational',
    serialNumber: 'CAR-CHILL-901',
    purchaseDate: '2022-04-12',
    warrantyExpiry: '2027-04-12',
    lastServiced: '2026-09-15',
  },
  {
    id: 'ast_8',
    assetTag: 'AST-GN-2020-001',
    name: 'Cummins 150kVA Emergency Backup Generator',
    category: 'Electrical',
    location: 'Central Utility Yard',
    building: 'Utility Shed',
    room: 'Generator Bay',
    status: 'Operational',
    serialNumber: 'CUM-150-GENX',
    purchaseDate: '2020-11-05',
    warrantyExpiry: '2030-11-05',
    lastServiced: '2026-10-05',
  },
]

const INITIAL_INVENTORY: InventoryItem[] = [
  {
    id: 'inv_1',
    sku: 'SP-ELE-001',
    name: 'T8 4ft 18W LED Tube Lamp (4000K Neutral)',
    category: 'Electrical',
    quantity: 14,
    minThreshold: 20,
    unit: 'tubes',
    shelfLocation: 'Shelf E-02',
    unitCost: 6.50,
  },
  {
    id: 'inv_2',
    sku: 'SP-AV-012',
    name: 'High-Speed HDMI 2.1 Cable 5-meter Braided',
    category: 'IT / AV',
    quantity: 3,
    minThreshold: 8,
    unit: 'pieces',
    shelfLocation: 'Bin A-04',
    unitCost: 14.20,
  },
  {
    id: 'inv_3',
    sku: 'SP-PLU-044',
    name: '1/2-inch Brass Quarter-Turn Ball Valve',
    category: 'Plumbing',
    quantity: 2,
    minThreshold: 5,
    unit: 'units',
    shelfLocation: 'Bin P-12',
    unitCost: 18.00,
  },
  {
    id: 'inv_4',
    sku: 'SP-HVC-019',
    name: 'MERV-13 Standard Air Filter 20x25x2',
    category: 'HVAC',
    quantity: 4,
    minThreshold: 10,
    unit: 'boxes (4pk)',
    shelfLocation: 'Pallet H-01',
    unitCost: 38.50,
  },
  {
    id: 'inv_5',
    sku: 'SP-ELE-088',
    name: 'Square-D 20-Amp Single-Pole Circuit Breaker',
    category: 'Electrical',
    quantity: 16,
    minThreshold: 6,
    unit: 'units',
    shelfLocation: 'Drawer E-14',
    unitCost: 12.00,
  },
  {
    id: 'inv_6',
    sku: 'SP-FNT-009',
    name: 'Heavy Duty 90-degree Steel L-Brackets & Fasteners',
    category: 'Furniture',
    quantity: 45,
    minThreshold: 15,
    unit: 'packs',
    shelfLocation: 'Bin F-03',
    unitCost: 8.75,
  },
  {
    id: 'inv_7',
    sku: 'SP-PLU-091',
    name: 'Commercial Kitchen Ceramic Stem Cartridge',
    category: 'Plumbing',
    quantity: 1,
    minThreshold: 4,
    unit: 'kits',
    shelfLocation: 'Drawer P-08',
    unitCost: 22.50,
  },
]

const STORAGE_KEY = 'campusfix_state_v1'

const AppContext = createContext<AppContextType | undefined>(undefined)

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUserRole, setCurrentUserRoleState] = useState<UserRole>(() => {
    const saved = localStorage.getItem('campusfix_role')
    return (saved as UserRole) || 'admin'
  })

  const [repairs, setRepairs] = useState<RepairRequest[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_repairs`)
      return saved ? JSON.parse(saved) : INITIAL_REPAIRS
    } catch {
      return INITIAL_REPAIRS
    }
  })

  const [assets, setAssets] = useState<SchoolAsset[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_assets`)
      return saved ? JSON.parse(saved) : INITIAL_ASSETS
    } catch {
      return INITIAL_ASSETS
    }
  })

  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_inventory`)
      return saved ? JSON.parse(saved) : INITIAL_INVENTORY
    } catch {
      return INITIAL_INVENTORY
    }
  })

  const [technicians] = useState<Technician[]>(INITIAL_TECHNICIANS)
  const [toasts, setToasts] = useState<ToastNotice[]>([])

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_repairs`, JSON.stringify(repairs))
    } catch (e) {
      console.error(e)
    }
  }, [repairs])

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_assets`, JSON.stringify(assets))
    } catch (e) {
      console.error(e)
    }
  }, [assets])

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_inventory`, JSON.stringify(inventory))
    } catch (e) {
      console.error(e)
    }
  }, [inventory])

  useEffect(() => {
    localStorage.setItem('campusfix_role', currentUserRole)
  }, [currentUserRole])

  const addToast = (toast: Omit<ToastNotice, 'id'>) => {
    const id = 'toast_' + Date.now() + Math.random().toString(36).substring(2, 6)
    setToasts((prev) => [...prev, { ...toast, id }])
    setTimeout(() => {
      removeToast(id)
    }, 4500)
  }

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }

  const setCurrentUserRole = (role: UserRole) => {
    setCurrentUserRoleState(role)
    const user = PRESET_USERS[role]
    addToast({
      title: `Switched profile to ${user.name}`,
      description: `Viewing workspace as ${user.roleTitle} (${role.toUpperCase()})`,
      type: 'info',
    })
  }

  const createRepair = (data: Omit<RepairRequest, 'id' | 'createdAt' | 'updatedAt' | 'activities'>): string => {
    const nextNum = 143 + repairs.length - INITIAL_REPAIRS.length
    const id = `REP-${String(nextNum).padStart(6, '0')}`
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16)

    const newRepair: RepairRequest = {
      ...data,
      id,
      createdAt: now,
      updatedAt: now,
      activities: [
        {
          id: 'act_' + Date.now(),
          timestamp: now,
          actorName: data.reportedBy,
          action: 'Fault ticket created',
          note: data.description,
        },
      ],
    }

    setRepairs((prev) => [newRepair, ...prev])

    // If an asset was referenced, flag it as Needs Repair if not already
    if (data.assetId) {
      setAssets((prev) =>
        prev.map((a) => (a.id === data.assetId ? { ...a, status: 'Needs Repair' } : a))
      )
    }

    addToast({
      title: `Work Order ${id} Created`,
      description: `Dispatched to school maintenance board.`,
      type: 'success',
    })

    return id
  }

  const updateRepairStatus = (repairId: string, status: RepairStatus, note?: string) => {
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16)
    const user = PRESET_USERS[currentUserRole]

    setRepairs((prev) =>
      prev.map((r) => {
        if (r.id !== repairId) return r
        const newActivities: RepairActivity[] = [
          {
            id: 'act_' + Date.now(),
            timestamp: now,
            actorName: user.name,
            action: `Status updated to ${status}`,
            note: note || undefined,
          },
          ...r.activities,
        ]
        return {
          ...r,
          status,
          updatedAt: now,
          activities: newActivities,
        }
      })
    )

    // If completed or verified and has asset, update asset condition
    if (status === 'Completed' || status === 'Verified') {
      const rep = repairs.find((r) => r.id === repairId)
      if (rep?.assetId) {
        setAssets((prev) =>
          prev.map((a) => (a.id === rep.assetId ? { ...a, status: 'Operational', lastServiced: now.split(' ')[0] } : a))
        )
      }
    }

    addToast({
      title: `${repairId} marked as ${status}`,
      description: note ? `Note: "${note}"` : undefined,
      type: status === 'Completed' ? 'success' : 'info',
    })
  }

  const assignTechnician = (repairId: string, technicianId: string) => {
    const tech = technicians.find((t) => t.id === technicianId)
    if (!tech) return
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16)
    const user = PRESET_USERS[currentUserRole]

    setRepairs((prev) =>
      prev.map((r) => {
        if (r.id !== repairId) return r
        return {
          ...r,
          assignedTechnicianId: tech.id,
          assignedTechnicianName: tech.name,
          status: r.status === 'Submitted' ? 'Assigned' : r.status,
          updatedAt: now,
          activities: [
            {
              id: 'act_' + Date.now(),
              timestamp: now,
              actorName: user.name,
              action: `Assigned job to ${tech.name} (${tech.specialty})`,
            },
            ...r.activities,
          ],
        }
      })
    )

    addToast({
      title: `Technician Assigned`,
      description: `${tech.name} assigned to work order ${repairId}.`,
      type: 'success',
    })
  }

  const createAsset = (data: Omit<SchoolAsset, 'id' | 'assetTag'>) => {
    const id = 'ast_' + Date.now()
    const prefix = data.category.substring(0, 2).toUpperCase()
    const year = new Date().getFullYear()
    const seq = String(assets.length + 1).padStart(3, '0')
    const assetTag = `AST-${prefix}-${year}-${seq}`

    const newAsset: SchoolAsset = {
      ...data,
      id,
      assetTag,
    }

    setAssets((prev) => [newAsset, ...prev])
    addToast({
      title: `Asset Registered: ${assetTag}`,
      description: `${data.name} placed in ${data.location}`,
      type: 'success',
    })
  }

  const updateAssetStatus = (assetId: string, status: SchoolAsset['status']) => {
    setAssets((prev) =>
      prev.map((a) => (a.id === assetId ? { ...a, status } : a))
    )
    addToast({
      title: `Asset Condition Updated`,
      description: `Status changed to ${status}`,
      type: 'info',
    })
  }

  const adjustInventoryQuantity = (itemId: string, delta: number) => {
    setInventory((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item
        const nextQty = Math.max(0, item.quantity + delta)
        return { ...item, quantity: nextQty }
      })
    )

    const itm = inventory.find((i) => i.id === itemId)
    if (itm) {
      const nextQty = Math.max(0, itm.quantity + delta)
      const action = delta > 0 ? `Restocked +${delta}` : `Deducted ${delta}`
      addToast({
        title: `${action} ${itm.unit}`,
        description: `${itm.name} balance is now ${nextQty} ${itm.unit}.`,
        type: nextQty <= itm.minThreshold ? 'warning' : 'success',
      })
    }
  }

  const createInventoryItem = (data: Omit<InventoryItem, 'id' | 'sku'>) => {
    const id = 'inv_' + Date.now()
    const prefix = data.category.substring(0, 3).toUpperCase()
    const seq = String(inventory.length + 1).padStart(3, '0')
    const sku = `SP-${prefix}-${seq}`

    const newItem: InventoryItem = {
      ...data,
      id,
      sku,
    }

    setInventory((prev) => [newItem, ...prev])
    addToast({
      title: `Inventory Item Added: ${sku}`,
      description: `${data.name} (${data.quantity} ${data.unit})`,
      type: 'success',
    })
  }

  const resetToDefaultData = () => {
    setRepairs(INITIAL_REPAIRS)
    setAssets(INITIAL_ASSETS)
    setInventory(INITIAL_INVENTORY)
    setCurrentUserRoleState('admin')
    localStorage.removeItem(`${STORAGE_KEY}_repairs`)
    localStorage.removeItem(`${STORAGE_KEY}_assets`)
    localStorage.removeItem(`${STORAGE_KEY}_inventory`)
    localStorage.removeItem('campusfix_role')
    addToast({
      title: `Demo Data Restored`,
      description: `System reset to initial sample state for demonstration.`,
      type: 'info',
    })
  }

  return (
    <AppContext.Provider
      value={{
        currentUser: PRESET_USERS[currentUserRole],
        setCurrentUserRole,
        repairs,
        assets,
        inventory,
        technicians,
        toasts,
        addToast,
        removeToast,
        createRepair,
        updateRepairStatus,
        assignTechnician,
        createAsset,
        updateAssetStatus,
        adjustInventoryQuantity,
        createInventoryItem,
        resetToDefaultData,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}
