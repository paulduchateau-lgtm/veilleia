/** Exécute le script Apps Script tel quel, avec des services Google simulés. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

const code = readFileSync("docs/apps-script/ingest-from-gmail.gs", "utf8");
const DAY = 24 * 3600 * 1000;
const ME = "moi@example.com";
type Res = { code: number; body: unknown };

function world() {
  const inserted = [{ id: "UC-1", slug: "cas-1", title: "Cas 1", status: "published" }];
  const w = {
    now: Date.parse("2026-12-23T08:00:00Z"),
    props: { INGEST_URL: "https://site.test/api/ingest", INGEST_SECRET: "ingest", SYNC_SECRET: "sync", ALLOWED_SENDER: ME } as Record<string, string>,
    mails: [] as { id: string; at: number; labels: string[]; sent: boolean }[],
    spam: 0,
    out: [] as { subject: string; body: string }[],
    calls: [] as string[],
    items: [] as object[],
    issues: [] as { fix: string; message: string }[],
    ingest: (): Res => ({ code: 201, body: { mode: "applied", inserted, updated: [], unchanged: [], rejected: [], warnings: [], sources_inserted: 1, demos_inserted: 0, edition: null } }),
    sync: (): Res => { w.issues = []; return { code: 200, body: { status: "ok" } }; },
    pipeline: (): Res => ({ code: 200, body: { issues: w.issues, items: w.items, counts: { served: 1 } } }),
    mail: (id: string, o: { ageDays?: number; done?: boolean; sent?: boolean } = {}) =>
      w.mails.push({ id, at: w.now - (o.ageDays ?? 0) * DAY, labels: o.done ? ["aucl-traite"] : [], sent: o.sent ?? true }),
    count: (c: string) => w.calls.filter((x) => x === c).length,
    subjects: () => w.out.map((m) => m.subject.replace("AI Use Case Library · ", "")),
    run: (fn = "processInbox"): unknown => {
      class FakeDate extends Date {
        constructor(...a: unknown[]) { super(...((a.length ? a : [w.now]) as [number])); }
        static now() { return w.now; }
      }
      const thread = (m: (typeof w.mails)[number]) => ({
        addLabel: (l: { getName: () => string }) => m.labels.push(l.getName()),
        getMessages: () => [{
          getId: () => m.id, getDate: () => new FakeDate(m.at), getSubject: () => "[AUCL-INGEST] ED-2026-52", getFrom: () => `Moi <${ME}>`,
          getAttachments: () => [], getPlainBody: () => '```json\n{"schema_version":"1.0"}\n```',
        }],
      });
      return runInNewContext(`${code}\n;${fn}();`, {
        Date: FakeDate,
        console: { log() {}, error() {} },
        PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => w.props[k] ?? null, setProperty: (k: string, v: string) => (w.props[k] = v) }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
        Session: { getEffectiveUser: () => ({ getEmail: () => ME }) },
        ScriptApp: { getProjectTriggers: () => [{ getHandlerFunction: () => "processInbox" }] },
        SpreadsheetApp: { getActiveSpreadsheet: () => ({ getName: () => "C", getId: () => "1", getUrl: () => "https://sheet", getOwner: () => ({ getEmail: () => ME }) }) },
        GmailApp: {
          search: (q: string) => {
            if (q.startsWith("in:spam")) return Array(w.spam).fill({});
            return w.mails
              .filter((m) => w.now - m.at < 14 * DAY && (!q.startsWith("in:sent") || m.sent) && !m.labels.some((l) => q.includes(`-label:${l}`)))
              .map(thread);
          },
          getUserLabelByName: (n: string) => ({ getName: () => n }),
          sendEmail: (_: string, subject: string, body: string) => w.out.push({ subject, body }),
        },
        UrlFetchApp: {
          fetch: (url: string, o: { method: string; headers: Record<string, string> }) => {
            const path = url.replace("https://site.test", "").split("?")[0];
            w.calls.push(`${o.method} ${path}`);
            expect(o.headers.Authorization).toBe(path === "/api/ingest" ? "Bearer ingest" : "Bearer sync");
            const r = path === "/api/ingest" ? w.ingest() : path === "/api/sync" ? w.sync() : w.pipeline();
            return { getResponseCode: () => r.code, getContentText: () => JSON.stringify(r.body) };
          },
        },
        Utilities: {
          sleep() {}, formatDate: (d: Date) => d.toISOString().slice(0, 10),
          DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
          computeDigest: (_: number, s: string) => createHash("sha256").update(s).digest(),
          base64Encode: (b: Buffer) => b.toString("base64"),
        },
      });
    },
  };
  return w;
}
const item = (o: object = {}) => ({ id: "UC-1", title: "Cas 1", stage: "online", page_checked: true, url: "https://site.test/use-cases/cas-1", ...o });

describe("script Gmail : surveillance", () => {
  let w: ReturnType<typeof world>;
  beforeEach(() => { w = world(); });

  it("confirme une fiche quand sa page est en ligne, une seule fois", () => {
    w.mail("m1");
    w.items = [item({ page_checked: false })];
    w.run();
    expect(w.subjects()).toEqual([expect.stringContaining("Rapport d'ingestion")]);
    w.items = [item()];
    w.run();
    w.run();
    expect(w.subjects().slice(1)).toEqual(["1 fiche(s) vérifiée(s) en ligne"]);
    expect(w.out[1].body).toContain("https://site.test/use-cases/cas-1");
    expect(w.count("post /api/ingest")).toBe(1);
  });

  it("alerte si la veille s'arrête, rappelle après 3 jours, puis signale la reprise", () => {
    w.mail("m1", { ageDays: 9, done: true });
    w.spam = 1;
    w.run();
    w.run();
    expect(w.subjects()).toEqual(["Surveillance : 1 problème(s)"]);
    expect(w.out[0].body).toMatch(/La veille n'arrive plus.*spams/);
    w.now += 3 * DAY;
    w.run();
    expect(w.out).toHaveLength(2);
    w.mail("m2", { done: true });
    w.run();
    expect(w.subjects()[2]).toBe("Surveillance : retour à la normale");
  });

  it("un message falsifié ne masque pas l'arrêt de la veille", () => {
    w.mail("faux", { sent: false, done: true });
    w.run();
    expect(w.out[0].body).toContain("La veille n'arrive plus");
  });

  it("corrige un écart par une synchronisation sans alerter", () => {
    w.mail("m1", { done: true });
    w.issues = [{ fix: "sync", message: "Cas 1 absente" }];
    w.run();
    expect(w.count("post /api/sync")).toBe(1);
    expect(w.out).toEqual([]);
  });

  it("alerte si la synchronisation est refusée ou si l'écart persiste", () => {
    w.mail("m1", { done: true });
    w.issues = [{ fix: "sync", message: "Cas 1 absente" }];
    w.sync = () => ({ code: 409, body: { reason: "chute du nombre de fiches" } });
    w.run();
    expect(w.out[0].body).toContain("chute du nombre de fiches");
    expect(w.out[0].body).toContain("Cas 1 absente");
  });

  it("ne synchronise pas pour un problème à corriger dans le classeur", () => {
    w.mail("m1", { done: true });
    w.issues = [{ fix: "human", message: "Ligne ignorée" }];
    w.run();
    expect(w.count("post /api/sync")).toBe(0);
    expect(w.out[0].body).toContain("Ligne ignorée");
  });

  it("site indisponible : alerte au deuxième échec seulement", () => {
    w.mail("m1", { done: true });
    w.pipeline = () => ({ code: 502, body: { message: "Sheets indisponible" } });
    w.run();
    expect(w.out).toEqual([]);
    w.run();
    expect(w.out[0].body).toContain("Sheets indisponible");
  });

  it("sans SYNC_SECRET : ingestion inchangée, site non contrôlé", () => {
    delete w.props.SYNC_SECRET;
    w.mail("m1");
    w.run();
    expect(w.calls).toEqual(["post /api/ingest"]);
    expect(w.mails[0].labels).toEqual(["aucl-traite"]);
    expect(w.run("checkSetup")).toContain("INACTIF");
  });

  it("une erreur de surveillance n'annule pas l'ingestion", () => {
    w.mail("m1");
    w.pipeline = () => ({ code: 200, body: {} });
    w.run();
    expect(w.mails[0].labels).toEqual(["aucl-traite"]);
    w.run();
    expect(w.count("post /api/ingest")).toBe(1);
  });

  it("checkSetup teste réellement le contrôle du site", () => {
    expect(w.run("checkSetup")).toContain("Contrôle du site : actif, 1 fiche(s) en ligne");
    w.pipeline = () => ({ code: 401, body: { error: "unauthorized" } });
    expect(w.run("checkSetup")).toContain("SYNC_SECRET du script différent");
  });
});
