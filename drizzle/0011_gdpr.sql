ALTER TABLE `reservation` ADD `imported_at` integer;--> statement-breakpoint
ALTER TABLE `user` ADD `last_active_at` integer;--> statement-breakpoint
UPDATE `reservation` SET `imported_at` = (cast(unixepoch('subsecond') * 1000 as integer)) WHERE `imported_from` IS NOT NULL;--> statement-breakpoint
UPDATE `user` SET `last_active_at` = coalesce((SELECT max(`updated_at`) FROM `session` WHERE `session`.`user_id` = `user`.`id`), `updated_at`, `created_at`);
