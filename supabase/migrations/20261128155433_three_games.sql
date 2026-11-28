-- Playhouse Cafe, Room Rescue and Tiny Train Team: the third, fourth and fifth game types.
--
-- Only adds their rows to the shared game_types table (game_type, score_max) so results under
-- these types can be saved. record_game_result is unchanged: it reads score_max from this table.

insert into private.game_types (game_type, score_max) values
  ('playhouse-cafe', 4),
  ('room-rescue', 5),
  ('tiny-train-team', 6);
