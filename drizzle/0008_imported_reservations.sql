PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_reservation` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`reserver_id` text,
	`quantity` integer DEFAULT 1 NOT NULL,
	`visibility` text DEFAULT 'named' NOT NULL,
	`purchased_at` integer,
	`seeking_partners` integer DEFAULT false NOT NULL,
	`note` text,
	`imported_from` text,
	`imported_name` text,
	`imported_comment` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `item`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reserver_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_reservation`("id", "item_id", "reserver_id", "quantity", "visibility", "purchased_at", "seeking_partners", "note", "created_at") SELECT "id", "item_id", "reserver_id", "quantity", "visibility", "purchased_at", "seeking_partners", "note", "created_at" FROM `reservation`;--> statement-breakpoint
DROP TABLE `reservation`;--> statement-breakpoint
ALTER TABLE `__new_reservation` RENAME TO `reservation`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `reservation_item_idx` ON `reservation` (`item_id`);--> statement-breakpoint
CREATE INDEX `reservation_reserver_idx` ON `reservation` (`reserver_id`);