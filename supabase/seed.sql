-- ---------------------------------------------------------------------------
-- Demonstration data
--
-- This is NOT a migration. It lives outside supabase/migrations/ on purpose,
-- so that running `npm run migrate` against a real deployment can never
-- insert demonstration rows. Apply it deliberately with `npm run seed`
-- (Supabase's own `supabase db reset` also picks up this path by convention).
--
-- The dataset mirrors the sample data the frontend currently holds in
-- client/src/context/AppContext.tsx, so the API returns a familiar board.
--
-- Ids are fixed rather than generated, which makes the seed idempotent and
-- gives the tests and the Swagger examples stable values to refer to.
-- Every statement is ON CONFLICT DO NOTHING, so re-seeding is safe.
--
-- Note on profiles: in a real Supabase deployment, profiles.id must equal the
-- user's auth.users.id. These seeded ids belong to no real auth user - they
-- exist so the API is demoable and testable on its own. `npm run token --
-- --role admin` mints a token whose `sub` is the seeded admin id below.
-- ---------------------------------------------------------------------------

-- --------------------------------------------------------------------------
-- People
-- --------------------------------------------------------------------------
insert into profiles (id, email, full_name, role, role_title, department, avatar_initials) values
  ('a0000000-0000-4000-8000-000000000001', 'm.vance@campus.edu',    'Dr. Marcus Vance', 'admin',      'Director of Campus Operations',  'Facilities & Plant Management', 'MV'),
  ('b0000000-0000-4000-8000-000000000001', 'a.rivera@campus.edu',   'Alex Rivera',      'technician', 'Lead Campus Electrician & Tech', 'Building Trades Team',          'AR'),
  ('b0000000-0000-4000-8000-000000000002', 'e.osei@campus.edu',     'Ebenezer Osei',    'technician', 'Plumbing Technician',            'Building Trades Team',          'EO'),
  ('b0000000-0000-4000-8000-000000000003', 'd.kim@campus.edu',      'David Kim',        'technician', 'HVAC Technician',                'Building Trades Team',          'DK'),
  ('b0000000-0000-4000-8000-000000000004', 'm.santos@campus.edu',   'Maria Santos',     'technician', 'Carpenter & General Trades',     'Building Trades Team',          'MS'),
  ('c0000000-0000-4000-8000-000000000001', 's.jenkins@campus.edu',  'Sarah Jenkins',    'staff',      'Head of Science Department',     'Academic Faculty (Science)',    'SJ'),
  ('c0000000-0000-4000-8000-000000000002', 'm.henderson@campus.edu','Mark Henderson',   'staff',      'Mathematics Teacher',            'Academic Faculty (Maths)',      'MH'),
  ('c0000000-0000-4000-8000-000000000003', 'c.oswald@campus.edu',   'Clara Oswald',     'staff',      'Head Librarian',                 'Library Services',              'CO'),
  ('c0000000-0000-4000-8000-000000000004', 'g.ramirez@campus.edu',  'Gordon Ramirez',   'staff',      'Catering Manager',               'Student Dining Services',       'GR'),
  ('c0000000-0000-4000-8000-000000000005', 'reception@campus.edu',  'Reception Desk',   'staff',      'Front of House',                 'Administration',                'RD')
on conflict (id) do nothing;

insert into technicians (profile_id, specialty, phone, duty_status) values
  ('b0000000-0000-4000-8000-000000000001', 'Electrical & AV Systems',        '+1 (555) 234-8901', 'On Duty'),
  ('b0000000-0000-4000-8000-000000000002', 'Plumbing & Hydraulic Lines',     '+1 (555) 234-8902', 'On Duty'),
  ('b0000000-0000-4000-8000-000000000003', 'HVAC & Refrigeration',           '+1 (555) 234-8903', 'Dispatched'),
  ('b0000000-0000-4000-8000-000000000004', 'General Carpentry & Structural', '+1 (555) 234-8904', 'Off Duty')
on conflict (profile_id) do nothing;

-- --------------------------------------------------------------------------
-- Asset register
-- --------------------------------------------------------------------------
insert into assets (id, asset_tag, name, category, building, room, status, serial_number, purchase_date, warranty_expiry, last_serviced) values
  ('d0000000-0000-4000-8000-000000000001', 'AST-AV-2024-001', 'Epson Pro Ceiling Projector 5000L',            'IT / AV',    'Block B',             'Room 204',             'Needs Repair',   'EP-5000-88231',  '2024-03-15', '2027-03-15', '2026-05-10'),
  ('d0000000-0000-4000-8000-000000000002', 'AST-EL-2023-089', 'Fluorescent Light Fixture Array',              'Electrical', 'Block A',             'Room 112',             'In Maintenance', 'FL-T8-9901',     '2023-01-20', '2026-01-20', '2026-10-01'),
  ('d0000000-0000-4000-8000-000000000003', 'AST-FN-2022-045', 'Library Solid Oak Study Carrels (Set 4)',      'Furniture',  'Main Library',        'Level 2 Reading Hall', 'Needs Repair',   'LIB-DESK-4X',    '2022-08-11', '2027-08-11', '2025-11-14'),
  ('d0000000-0000-4000-8000-000000000004', 'AST-HV-2023-012', 'Thermo Fisher Fume Hood Model 30',             'HVAC',       'Science Complex',     'Lab 2',                'Needs Repair',   'TF-FH30-5541',   '2023-05-19', '2028-05-19', '2026-08-22'),
  ('d0000000-0000-4000-8000-000000000005', 'AST-EL-2021-018', 'Industrial 56-inch Ceiling Fan',               'Electrical', 'Science Complex',     'Lab 1',                'Operational',    'IND-FAN-112',    '2021-09-02', '2026-09-02', '2026-10-20'),
  ('d0000000-0000-4000-8000-000000000006', 'AST-PL-2024-033', 'Commercial Dual Pot Sink & Grease Trap',       'Plumbing',   'Student Dining Hall', 'Kitchen Dish Pit',     'In Maintenance', 'CDP-2024-GT',    '2024-01-10', '2029-01-10', '2026-10-22'),
  ('d0000000-0000-4000-8000-000000000007', 'AST-HV-2022-004', 'Carrier 10-Ton Rooftop Chiller Unit',          'HVAC',       'Sports Complex',      'Roof Plant 1',         'Operational',    'CAR-CHILL-901',  '2022-04-12', '2027-04-12', '2026-09-15'),
  ('d0000000-0000-4000-8000-000000000008', 'AST-GN-2020-001', 'Cummins 150kVA Emergency Backup Generator',    'Electrical', 'Utility Shed',        'Generator Bay',        'Operational',    'CUM-150-GENX',   '2020-11-05', '2030-11-05', '2026-10-05')
on conflict (id) do nothing;

-- --------------------------------------------------------------------------
-- Spare-part stock. The first four sit at or below their threshold, so the
-- dashboard's low-stock figure is non-zero straight after seeding.
-- --------------------------------------------------------------------------
insert into inventory_items (id, sku, name, category, quantity, min_threshold, unit, shelf_location, unit_cost) values
  ('e0000000-0000-4000-8000-000000000001', 'SP-ELE-001', 'T8 4ft 18W LED Tube Lamp (4000K Neutral)',                'Electrical', 14, 20, 'tubes',       'Shelf E-02',  6.50),
  ('e0000000-0000-4000-8000-000000000002', 'SP-AV-012',  'High-Speed HDMI 2.1 Cable 5-meter Braided',               'IT / AV',     3,  8, 'pieces',      'Bin A-04',   14.20),
  ('e0000000-0000-4000-8000-000000000003', 'SP-PLU-044', '1/2-inch Brass Quarter-Turn Ball Valve',                  'Plumbing',    2,  5, 'units',       'Bin P-12',   18.00),
  ('e0000000-0000-4000-8000-000000000004', 'SP-HVC-019', 'MERV-13 Standard Air Filter 20x25x2',                     'HVAC',        4, 10, 'boxes (4pk)', 'Pallet H-01', 38.50),
  ('e0000000-0000-4000-8000-000000000005', 'SP-ELE-088', 'Square-D 20-Amp Single-Pole Circuit Breaker',             'Electrical', 16,  6, 'units',       'Drawer E-14', 12.00),
  ('e0000000-0000-4000-8000-000000000006', 'SP-FNT-009', 'Heavy Duty 90-degree Steel L-Brackets & Fasteners',       'Furniture',  45, 15, 'packs',       'Bin F-03',    8.75),
  ('e0000000-0000-4000-8000-000000000007', 'SP-PLU-091', 'Commercial Kitchen Ceramic Stem Cartridge',               'Plumbing',    1,  4, 'kits',        'Drawer P-08', 22.50)
on conflict (id) do nothing;

-- --------------------------------------------------------------------------
-- Work orders. Ticket numbers are given explicitly here; repair_ticket_seq
-- starts at 143, so the next ticket the API creates follows REP-000142.
-- --------------------------------------------------------------------------
insert into repairs (id, ticket_number, title, description, asset_id, building, room, category, priority, status, reported_by, assigned_technician_id, estimated_hours, created_at, updated_at) values
  ('f0000000-0000-4000-8000-000000000001', 'REP-000142',
   'Ceiling mounted 4K projector flickering during lectures',
   'During physics lectures the projector lamp flashes intermittently then disconnects the HDMI feed. Needs bulb and ballast check.',
   'd0000000-0000-4000-8000-000000000001', 'Block B', 'Room 204', 'IT / AV', 'Urgent', 'In Progress',
   'c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 2.50,
   '2026-10-21 08:30+00', '2026-10-22 14:15+00'),

  ('f0000000-0000-4000-8000-000000000002', 'REP-000141',
   'Main classroom LED lighting ballast buzzing loudly',
   'Tubes flickering at the back of the classroom, making a loud hum and causing eye strain for students.',
   'd0000000-0000-4000-8000-000000000002', 'Block A', 'Room 112', 'Electrical', 'High', 'Assigned',
   'c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 1.50,
   '2026-10-22 10:10+00', '2026-10-22 11:00+00'),

  ('f0000000-0000-4000-8000-000000000003', 'REP-000140',
   'Science Lab 2 chemical fume hood low airflow warning',
   'Digital display warning light amber; air velocity sensor indicates below the 80 FPM safe exhaust threshold.',
   'd0000000-0000-4000-8000-000000000004', 'Science Complex', 'Lab 2', 'HVAC', 'Urgent', 'In Progress',
   'c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003', 4.00,
   '2026-10-22 07:45+00', '2026-10-22 09:20+00'),

  ('f0000000-0000-4000-8000-000000000004', 'REP-000139',
   'Study desks loose joints and broken edging',
   'Four wooden study desks have wobbling metal leg brackets and splintered laminate edging.',
   'd0000000-0000-4000-8000-000000000003', 'Main Library', 'Level 2 Reading Hall', 'Furniture', 'Low', 'Awaiting Parts',
   'c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004', 2.00,
   '2026-10-20 11:20+00', '2026-10-21 16:00+00'),

  ('f0000000-0000-4000-8000-000000000005', 'REP-000138',
   'Cafeteria dual sink hot water supply valve leaking',
   'Continuous water drip beneath the dishwashing station, filling a bucket every 30 minutes.',
   'd0000000-0000-4000-8000-000000000006', 'Student Dining Hall', 'Main Kitchen Dish Pit', 'Plumbing', 'High', 'In Progress',
   'c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002', 1.00,
   '2026-10-22 13:00+00', '2026-10-22 14:10+00'),

  ('f0000000-0000-4000-8000-000000000006', 'REP-000137',
   'Ceiling fan high speed vibration resolved',
   'Blade imbalance caused heavy wobbling. Balanced the blades and tightened the anchoring bolts.',
   'd0000000-0000-4000-8000-000000000005', 'Science Complex', 'Lab 1', 'Electrical', 'Medium', 'Completed',
   'c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 1.00,
   '2026-10-19 09:00+00', '2026-10-20 11:30+00'),

  ('f0000000-0000-4000-8000-000000000007', 'REP-000136',
   'Front entrance security gate hydraulic arm fluid topped up',
   'Door was slamming hard against the frame. Regulated the hydraulic dampener valves and verified the latch.',
   null, 'Admin Building', 'Main Foyer', 'Structural', 'Medium', 'Verified',
   'c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000004', null,
   '2026-10-18 14:00+00', '2026-10-19 16:30+00')
on conflict (id) do nothing;

-- --------------------------------------------------------------------------
-- Audit trail for the seeded work orders
-- --------------------------------------------------------------------------
insert into repair_activities (id, repair_id, actor_id, action, note, created_at) values
  ('11110000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Reported problem with projector flicker', null, '2026-10-21 08:30+00'),
  ('11110000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Triage reviewed and assigned to Alex Rivera', 'Priority escalated due to scheduled midterm exams.', '2026-10-21 09:15+00'),
  ('11110000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Status updated to In Progress', 'Inspecting cable ducting and replacement lamp.', '2026-10-22 14:15+00'),

  ('11110000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'Created maintenance report', null, '2026-10-22 10:10+00'),
  ('11110000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Assigned job to Alex Rivera', null, '2026-10-22 11:00+00'),

  ('11110000-0000-4000-8000-000000000006', 'f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Emergency fault ticket submitted', null, '2026-10-22 07:45+00'),
  ('11110000-0000-4000-8000-000000000007', 'f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'Urgent dispatch to David Kim', null, '2026-10-22 08:00+00'),
  ('11110000-0000-4000-8000-000000000008', 'f0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'Inspecting roof exhaust blower motor', null, '2026-10-22 09:20+00'),

  ('11110000-0000-4000-8000-000000000009', 'f0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', 'Reported furniture wear', null, '2026-10-20 11:20+00'),
  ('11110000-0000-4000-8000-000000000010', 'f0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000004', 'Status updated to Awaiting Parts', 'Awaiting arrival of heavy duty corner brackets.', '2026-10-21 16:00+00'),

  ('11110000-0000-4000-8000-000000000011', 'f0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000004', 'Reported plumbing leak', null, '2026-10-22 13:00+00'),
  ('11110000-0000-4000-8000-000000000012', 'f0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000002', 'Shut off isolation valve; replacing compression gasket', null, '2026-10-22 14:10+00'),

  ('11110000-0000-4000-8000-000000000013', 'f0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000001', 'Reported vibration noise', null, '2026-10-19 09:00+00'),
  ('11110000-0000-4000-8000-000000000014', 'f0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001', 'Status updated to Completed', 'Work completed, fan tested at all speeds.', '2026-10-20 11:30+00'),

  ('11110000-0000-4000-8000-000000000015', 'f0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000005', 'Ticket submitted', null, '2026-10-18 14:00+00'),
  ('11110000-0000-4000-8000-000000000016', 'f0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000004', 'Status updated to Completed', 'Repaired and dampener adjusted.', '2026-10-19 15:00+00'),
  ('11110000-0000-4000-8000-000000000017', 'f0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000001', 'Status updated to Verified', 'Inspected and verified closed.', '2026-10-19 16:30+00')
on conflict (id) do nothing;

-- --------------------------------------------------------------------------
-- Parts consumed. Quantities here are historical record; they are not
-- deducted from inventory_items again, because the seeded stock levels above
-- already represent the balance after this consumption.
-- --------------------------------------------------------------------------
insert into repair_parts (repair_id, inventory_item_id, quantity) values
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 1),
  ('f0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000007', 1)
on conflict (repair_id, inventory_item_id) do nothing;
