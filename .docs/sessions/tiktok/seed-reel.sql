-- Référentiel réel pour la capture vidéo, dans la base JETABLE du banc.
-- Ne touche à aucune donnée de jeu : seules les tables ref_* et commune_odonymes.
-- Les raretés et scores suivent les formules du GDD (§2.2, §2.4).

insert into ref_regions (code, nom) values
  ('53', 'Bretagne'),
  ('11', 'Île-de-France'),
  ('84', 'Auvergne-Rhône-Alpes'),
  ('44', 'Grand Est')
on conflict (code) do nothing;

insert into ref_departements (code, nom, code_region, population) values
  ('29', 'Finistère', '53', 909028),
  ('35', 'Ille-et-Vilaine', '53', 1075840),
  ('75', 'Paris', '11', 2133111),
  ('69', 'Rhône', '84', 1883844),
  ('67', 'Bas-Rhin', '44', 1132500)
on conflict (code) do nothing;

insert into ref_communes
  (code_insee, nom, code_departement, code_region, population, rarete, score_base)
values
  ('29232', 'Quimper',            '29', '53',  63849, 'EPIQUE',      2304),
  ('35238', 'Rennes',             '35', '53', 222485, 'LEGENDAIRE',  2711),
  ('75056', 'Paris',              '75', '11', 2133111, 'MYTHIQUE',   3477),
  ('69123', 'Lyon',               '69', '84',  522250, 'MYTHIQUE',   3600),
  ('67000', 'Strasbourg',         '67', '44',  291313, 'MYTHIQUE',   3277),
  ('29172', 'Locronan',           '29', '53',     784, 'COMMUNE',     900),
  ('29066', 'Concarneau',         '29', '53',   20608, 'EPIQUE',     1704),
  ('29019', 'Brest',              '29', '53',  139926, 'LEGENDAIRE', 2546),
  ('35253', 'Saint-Malo',         '35', '53',   46803, 'EPIQUE',     2100),
  ('69034', 'Caluire-et-Cuire',   '69', '84',   43294, 'EPIQUE',     2075),
  ('67066', 'Barr',               '67', '44',    7100, 'RARE',       1404),
  ('29011', 'Bannalec',           '29', '53',    5600, 'RARE',       1376)
on conflict (code_insee) do update
  set nom = excluded.nom,
      population = excluded.population,
      rarete = excluded.rarete,
      score_base = excluded.score_base;

insert into ref_odonymes (nom_normalise, nom_affichage, nb_communes, rarete, score_base) values
  ('RUE DES ECOLES',      'Rue des Écoles',      1200, 'COMMUNE',      736),
  ('RUE DE L EGLISE',     'Rue de l’Église',     4800, 'COMMUNE',      620),
  ('RUE DU FOUR',         'Rue du Four',           34, 'RARE',        1522),
  ('RUE DES LICES',       'Rue des Lices',         11, 'RARE',        1858),
  ('PLACE DU MARCHE',     'Place du Marché',       68, 'RARE',        1356),
  ('IMPASSE DES AJONCS',  'Impasse des Ajoncs',     3, 'LEGENDAIRE',  2450)
on conflict (nom_normalise) do nothing;

insert into commune_odonymes (code_insee, odonyme_id)
select c.code_insee, o.id
from ref_communes c
cross join ref_odonymes o
where c.code_insee in ('29232', '35238', '75056', '69123', '67000', '29066', '29019', '35253')
on conflict do nothing;
