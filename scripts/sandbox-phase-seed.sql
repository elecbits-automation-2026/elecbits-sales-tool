truncate sales.temperature_moves, sales.deal_moves, sales.rfq_links, sales.tasks,
         sales.org_activities, sales.commitments, sales.deals, core.contacts,
         sales.people_detail, core.orgs, core.people cascade;
insert into core.people (id, name, email, auth_id) values
  ('11111111-1111-1111-1111-111111111111','Admin Person','admin@eb.in','aaaaaaaa-0000-0000-0000-000000000001'),
  ('22222222-2222-2222-2222-222222222222','Agent Person','agent@eb.in','aaaaaaaa-0000-0000-0000-000000000002'),
  ('33333333-3333-3333-3333-333333333333','Lead Person','lead@eb.in','aaaaaaaa-0000-0000-0000-000000000003');
insert into sales.people_detail (person_id, role) values
  ('11111111-1111-1111-1111-111111111111','admin'),
  ('22222222-2222-2222-2222-222222222222','agent'),
  ('33333333-3333-3333-3333-333333333333','dept_head');
insert into core.orgs (id, name, owner_id) values
  ('aaaa0000-0000-0000-0000-00000000000a','Schneider Electric','22222222-2222-2222-2222-222222222222');
insert into sales.deals (id, code, org_id, owner_id, value, temperature) values
  ('dddd0000-0000-0000-0000-00000000000d','EB-T-0001','aaaa0000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222',500000,'cold'),
  ('dddd0000-0000-0000-0000-00000000000e','EB-T-0002','aaaa0000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222',900000,'hot');
