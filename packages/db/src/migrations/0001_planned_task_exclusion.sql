-- BR-CAL-04: half-open intervals allow adjacency, never overlapping planned work for one user.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE task_blocks ADD CONSTRAINT task_blocks_planned_no_overlap
  EXCLUDE USING gist (user_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
  WHERE (status = 'PLANNED');
