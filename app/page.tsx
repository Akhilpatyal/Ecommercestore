import { Suspense } from "react";
import { prisma } from "../lib/prisma";
import { browse } from "../lib/catalog.mjs";
import Store from "./Store";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Results({ searchParams }: Props) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (value) params.set(key, Array.isArray(value) ? value[0] : value);
  }
  const catalog = await browse(prisma, params);
  return <Store selected={0} catalog={catalog} />;
}

export default function Home(props: Props) {
  return <Suspense fallback={<main role="status">Loading the pantry…</main>}>
    <Results {...props} />
  </Suspense>;
}