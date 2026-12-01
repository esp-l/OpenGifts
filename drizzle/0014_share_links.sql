CREATE TABLE `list_family` (
	`wishlist_id` text NOT NULL,
	`family_id` text NOT NULL,
	PRIMARY KEY(`wishlist_id`, `family_id`),
	FOREIGN KEY (`wishlist_id`) REFERENCES `wishlist`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`family_id`) REFERENCES `family`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `list_share_access` (
	`wishlist_id` text NOT NULL,
	`user_id` text NOT NULL,
	`share_code` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`wishlist_id`, `user_id`),
	FOREIGN KEY (`wishlist_id`) REFERENCES `wishlist`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `list_share_access_user_idx` ON `list_share_access` (`user_id`);--> statement-breakpoint
ALTER TABLE `wishlist` ADD `audience` text DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE `wishlist` ADD `share_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `wishlist_share_code_unique` ON `wishlist` (`share_code`);--> statement-breakpoint
ALTER TABLE `user` ADD `sharing_chosen_at` integer;