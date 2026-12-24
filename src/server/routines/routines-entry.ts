import "server-only";
import { db } from "~/server/db";
import { sendRoutineFired } from "~/server/routines/send-routine-fired";
import { tickRoutines } from "~/server/routines/tick-routines";

export const tickDueRoutines = () =>
  tickRoutines({ db, sendRoutineFired, now: new Date() });
