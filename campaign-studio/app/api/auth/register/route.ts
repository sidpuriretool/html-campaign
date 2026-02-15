import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { createUser, getUserByUsername } from "@/lib/db";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";

export async function POST(req: NextRequest) {
  const { username, password } = await req.json();

  if (!username || !password) {
    return NextResponse.json(
      { error: "Username and password required" },
      { status: 400 }
    );
  }

  if (password.length < 4) {
    return NextResponse.json(
      { error: "Password must be at least 4 characters" },
      { status: 400 }
    );
  }

  const existing = getUserByUsername(username);
  if (existing) {
    return NextResponse.json(
      { error: "Username already taken" },
      { status: 409 }
    );
  }

  const id = randomUUID();
  const hash = await bcrypt.hash(password, 10);
  createUser(id, username, hash);

  const session = await getSession();
  session.userId = id;
  session.username = username;
  await session.save();

  return NextResponse.json({ ok: true, username });
}
