import { ensureDemoData } from "../../../../lib/demo-seed";
import { fail, json } from "../../../../lib/server";

export async function POST() {
  try {
    return json(await ensureDemoData());
  } catch (error) {
    console.error("demo bootstrap failed", error);
    return fail("Não foi possível preparar a central. Verifique a conexão e tente novamente.", 500);
  }
}
