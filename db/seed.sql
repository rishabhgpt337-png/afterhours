INSERT INTO users (id,name,city,bio,role) VALUES
('demo','Alex', 'Bengaluru','','admin'),
('mira','Mira Kapoor','Bengaluru','Good music and better company.','guest'),
('dev','Dev Rao','Bengaluru','I bring people together around a table.','guest'),
('anika','Anika Sen','Mumbai','A home for creative evenings.','guest') ON CONFLICT DO NOTHING;
INSERT INTO host_profiles (user_id,status,paid) VALUES ('mira','approved',true),('dev','approved',true),('anika','approved',true) ON CONFLICT DO NOTHING;
INSERT INTO events (id,host_id,title,description,category,cover,starts_at,city,area,address,capacity,age,tags)
SELECT id,host,title,description,category,'/photos/'||photo||'.jpg',date_trunc('day',now()) + days * interval '1 day' + interval '13 hours',city,area,'Demo venue · '||area||', '||city,capacity,age,ARRAY[vibe]
FROM (VALUES
('rooftop-frequency','mira','Rooftop Frequency','A sunset-to-late set above the city. Come for the warm-up vinyl, stay for the lights and the people.','Music','roof',3,'Bengaluru','Indiranagar',40,21,'High energy'),
('supper-club','dev','The Sunday Supper Club','A small table, a seasonal menu and an evening to get to know new people.','Food & Drink','dinner',4,'Bengaluru','Koramangala',18,18,'Intimate'),
('board-games','mira','Boards & Banter','An open table for first-timers and seasoned players. Bring a favorite game or pick one on arrival.','Games','games',5,'Bengaluru','HSR Layout',28,0,'Low-key'),
('clay-social','dev','Clay & Conversation','Make a small piece by hand at a relaxed open studio. All materials provided.','Creative','clay',6,'Bengaluru','Jayanagar',15,18,'Low-key'),
('living-room','mira','Living Room Sessions','A close-up acoustic set in a cozy room.','Music','music',7,'Bengaluru','Ulsoor',24,18,'Intimate'),
('coffee-walk','dev','The Slow Coffee Walk','Explore neighborhood coffee spots with a friendly group.','Community','coffee',8,'Bengaluru','Church Street',20,0,'Outdoors'),
('dusk-tables','anika','Dusk at the Long Table','Sit down with a few strangers and share a late dinner.','Food & Drink','dinner',9,'Mumbai','Bandra West',16,18,'Intimate'),
('studio-night','anika','Open Studio Night','An evening of making things at the neighborhood studio.','Creative','clay',10,'Mumbai','Lower Parel',18,18,'Low-key'),
('needle-drop','anika','The Needle Drop','Bring one record and play a side for the room.','Music','music',11,'Mumbai','Fort',22,21,'High energy'),
('coffee-circle','dev','Coffee Circle','A weekend coffee meetup for people new to the area.','Community','coffee',12,'Bengaluru','Whitefield',23,0,'Low-key')
) AS s(id,host,title,description,category,photo,days,city,area,capacity,age,vibe) ON CONFLICT DO NOTHING;
INSERT INTO ticket_tiers (id,event_id,name,price,quantity)
SELECT id||'-general',id,CASE WHEN category IN ('Games','Community') THEN 'RSVP' ELSE 'General admission' END,
CASE category WHEN 'Music' THEN 49900 WHEN 'Food & Drink' THEN 89900 WHEN 'Creative' THEN 34900 ELSE 0 END,capacity FROM events ON CONFLICT DO NOTHING;