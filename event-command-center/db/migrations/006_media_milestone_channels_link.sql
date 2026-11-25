-- Media & PR milestones: support multiple social channels per milestone and
-- an optional link to the published post/press release, instead of a single
-- free-text "channel" field.

ALTER TABLE media_milestones ADD COLUMN channels TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE media_milestones ADD COLUMN link_url TEXT;

-- Backfill: fold the old free-text channel value into the new array so
-- existing rows aren't silently emptied out.
UPDATE media_milestones SET channels = ARRAY[channel] WHERE channel IS NOT NULL AND channel != '';

ALTER TABLE media_milestones DROP COLUMN channel;
