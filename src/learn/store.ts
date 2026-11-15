import { dbConfigured, query } from "@/db";

import type { Lesson } from "./lesson";

/* Lessons are kept per account so a learner can come back to one they paid for, and download it
   again on another device. If there is no database the lesson is still returned — it just is not
   stored, and the API says so by leaving `saved` false. */

export type StoredLesson = {
  id: string;
  goal: string;
  topic: string;
  level: string;
  sourceTitle: string;
  sourceUrl: string;
  lesson: Lesson;
  createdAt: string;
};

function rowToLesson(row: Record<string, unknown>): StoredLesson {
  return {
    id: String(row.id),
    goal: String(row.goal ?? ""),
    topic: String(row.topic ?? ""),
    level: String(row.level ?? "beginner"),
    sourceTitle: String(row.source_title ?? ""),
    sourceUrl: String(row.source_url ?? ""),
    lesson: row.body as Lesson,
    createdAt: String(row.created_at ?? ""),
  };
}

export async function findLesson(userId: string, goal: string, topic: string): Promise<StoredLesson | null> {
  if (!dbConfigured()) return null;
  const rows = await query<Record<string, unknown>>(
    `select * from lessons where user_id = $1 and lower(goal) = lower($2) and lower(topic) = lower($3) and created_at > now() - interval '90 days' order by created_at desc limit 1`,
    [userId, goal.slice(0, 300), topic.slice(0, 200)],
  ).catch(() => []);
  return rows[0] ? rowToLesson(rows[0]) : null;
}

export async function saveLesson(input: {
  userId: string;
  goal: string;
  topic: string;
  level: string;
  sourceTitle?: string;
  sourceUrl?: string;
  lesson: Lesson;
}): Promise<StoredLesson | null> {
  if (!dbConfigured()) return null;
  const id = `l_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const rows = await query<Record<string, unknown>>(
    `insert into lessons (id, user_id, goal, topic, level, source_title, source_url, body)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
    [id, input.userId, input.goal.slice(0, 300), input.topic.slice(0, 200), input.level, input.sourceTitle?.slice(0, 300) ?? "", input.sourceUrl?.slice(0, 500) ?? "", JSON.stringify(input.lesson)],
  ).catch(() => []);
  return rows[0] ? rowToLesson(rows[0]) : null;
}

export async function getLesson(userId: string, id: string): Promise<StoredLesson | null> {
  if (!dbConfigured()) return null;
  const rows = await query<Record<string, unknown>>(`select * from lessons where id = $1 and user_id = $2 limit 1`, [id, userId]).catch(() => []);
  return rows[0] ? rowToLesson(rows[0]) : null;
}

export async function listLessons(userId: string, limit = 30): Promise<StoredLesson[]> {
  if (!dbConfigured()) return [];
  const rows = await query<Record<string, unknown>>(`select * from lessons where user_id = $1 order by created_at desc limit $2`, [userId, Math.min(60, Math.max(1, limit))]).catch(() => []);
  return rows.map(rowToLesson);
}

/* ----- maps ----- */

import type { LearningMap } from "./map";

export type StoredMap = { id: string; goal: string; topic: string; map: LearningMap; createdAt: string };

export async function findMap(userId: string, goal: string, topic: string): Promise<StoredMap | null> {
  if (!dbConfigured()) return null;
  const rows = await query<Record<string, unknown>>(
    `select * from learn_maps where user_id = $1 and lower(goal) = lower($2) and lower(topic) = lower($3) and created_at > now() - interval '90 days' order by created_at desc limit 1`,
    [userId, goal.slice(0, 300), topic.slice(0, 200)],
  ).catch(() => []);
  if (!rows[0]) return null;
  return { id: String(rows[0].id), goal: String(rows[0].goal), topic: String(rows[0].topic), map: rows[0].body as LearningMap, createdAt: String(rows[0].created_at) };
}

export async function saveMap(input: { userId: string; goal: string; topic: string; map: LearningMap }): Promise<StoredMap | null> {
  if (!dbConfigured()) return null;
  const id = `m_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const rows = await query<Record<string, unknown>>(
    `insert into learn_maps (id, user_id, goal, topic, body) values ($1, $2, $3, $4, $5) returning *`,
    [id, input.userId, input.goal.slice(0, 300), input.topic.slice(0, 200), JSON.stringify(input.map)],
  ).catch(() => []);
  if (!rows[0]) return null;
  return { id: String(rows[0].id), goal: String(rows[0].goal), topic: String(rows[0].topic), map: rows[0].body as LearningMap, createdAt: String(rows[0].created_at) };
}

export async function getMap(userId: string, id: string): Promise<StoredMap | null> {
  if (!dbConfigured()) return null;
  const rows = await query<Record<string, unknown>>(`select * from learn_maps where id = $1 and user_id = $2 limit 1`, [id, userId]).catch(() => []);
  if (!rows[0]) return null;
  return { id: String(rows[0].id), goal: String(rows[0].goal), topic: String(rows[0].topic), map: rows[0].body as LearningMap, createdAt: String(rows[0].created_at) };
}
