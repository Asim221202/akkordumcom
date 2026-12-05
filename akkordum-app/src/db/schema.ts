import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// Define the 'users' table using Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').default('admin').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'artists' table
export const artists = pgTable('artists', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  genre: text('genre').default('Azərbaycan Rok / Estrada').notNull(),
  bio: text('bio'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'albums' table
export const albums = pgTable('albums', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  artistId: integer('artist_id')
    .references(() => artists.id, { onDelete: 'cascade' })
    .notNull(),
  releaseYear: integer('release_year'),
  createdAt: timestamp('created_at').defaultNow(),
});

// Define the 'songs' table storing ChordPro content and musical metadata
export const songs = pgTable('songs', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  artistId: integer('artist_id')
    .references(() => artists.id, { onDelete: 'cascade' })
    .notNull(),
  albumId: integer('album_id').references(() => albums.id, { onDelete: 'set null' }),
  originalKey: text('original_key').default('Am').notNull(),
  capo: integer('capo').default(0).notNull(),
  tempo: integer('tempo').default(110).notNull(),
  timeSignature: text('time_signature').default('4/4').notNull(),
  rhythmPattern: text('rhythm_pattern').default('↓ ↓ ↑ ↑ ↓ ↑').notNull(),
  difficulty: text('difficulty').default('Orta').notNull(),
  chordProContent: text('chord_pro_content').notNull(),
  viewsCount: integer('views_count').default(1).notNull(),
  isFeatured: boolean('is_featured').default(false).notNull(),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  songs: many(songs),
}));

export const artistsRelations = relations(artists, ({ many }) => ({
  albums: many(albums),
  songs: many(songs),
}));

export const albumsRelations = relations(albums, ({ one, many }) => ({
  artist: one(artists, {
    fields: [albums.artistId],
    references: [artists.id],
  }),
  songs: many(songs),
}));

export const songsRelations = relations(songs, ({ one }) => ({
  artist: one(artists, {
    fields: [songs.artistId],
    references: [artists.id],
  }),
  album: one(albums, {
    fields: [songs.albumId],
    references: [albums.id],
  }),
}));
