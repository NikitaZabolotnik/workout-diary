// src/repositories/TemplatesRepository.ts
import firestore from "@react-native-firebase/firestore";
import type { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

import type { Template } from "../models/Template";
import type { Set as WorkoutSet } from "../models/Set";

type TemplateDoc = {
  title: string;
  note: string;
  exerciseIds: string[];
  sets: WorkoutSet[];

  // ✅ offline-safe timestamps (клиентские)
  createdAt: FirebaseFirestoreTypes.Timestamp;
  updatedAt: FirebaseFirestoreTypes.Timestamp;

  // ✅ (опционально) серверные
  createdAtServer?: any;
  updatedAtServer?: any;
};

export interface ITemplatesRepository {
  list(uid: string): Promise<Template[]>;
  getById(uid: string, templateId: string): Promise<Template | null>;

  create(uid: string, template: Omit<Template, "id">): Promise<string>;
  delete(uid: string, templateId: string): Promise<void>;

  updateMeta(
    uid: string,
    templateId: string,
    patch: { title: string; note?: string }
  ): Promise<void>;

  updateStructure(
    uid: string,
    templateId: string,
    patch: { exerciseIds: string[]; sets: WorkoutSet[] }
  ): Promise<void>;

  subscribe(
    uid: string,
    onData: (templates: Template[]) => void,
    onError?: (error: unknown) => void
  ): () => void;
}

function assertUid(uid: string) {
  if (!uid) throw new Error("uid is required");
}

function snapExists(snap: any): boolean {
  const ex = snap?.exists;
  return typeof ex === "function" ? ex.call(snap) : Boolean(ex);
}

function nowTs(): FirebaseFirestoreTypes.Timestamp {
  return firestore.Timestamp.fromMillis(Date.now()) as any;
}

export class FirestoreTemplatesRepository implements ITemplatesRepository {
  private templatesCol(uid: string) {
    return firestore().collection("users").doc(uid).collection("templates");
  }

  private mapDoc(
    id: string,
    data: FirebaseFirestoreTypes.DocumentData | Partial<TemplateDoc>
  ): Template {
    const d: any = data ?? {};
    return {
      id,
      title: String(d.title ?? ""),
      note: String(d.note ?? ""),
      exerciseIds: Array.isArray(d.exerciseIds) ? d.exerciseIds.map(String) : [],
      sets: Array.isArray(d.sets) ? d.sets : [],
    };
  }

  private async getQuerySafe(q: FirebaseFirestoreTypes.Query) {
    // OFFLINE-FIRST: cache-first -> fallback
    try {
      return await q.get({ source: "cache" });
    } catch {
      return await q.get();
    }
  }

  private async getDocSafe(ref: FirebaseFirestoreTypes.DocumentReference) {
    // OFFLINE-FIRST: cache-first -> fallback
    try {
      const snapCache = await ref.get({ source: "cache" });
      if (snapExists(snapCache)) return snapCache;
    } catch {
      // ignore
    }
    return await ref.get();
  }

  async list(uid: string): Promise<Template[]> {
    assertUid(uid);

    const q = this.templatesCol(uid).orderBy("updatedAt", "desc");
    const snap = await this.getQuerySafe(q);

    return snap.docs.map((d) => this.mapDoc(d.id, d.data()));
  }

  subscribe(
    uid: string,
    onData: (templates: Template[]) => void,
    onError?: (error: unknown) => void
  ) {
    if (!uid) {
      onData([]);
      return () => {};
    }

    return this.templatesCol(uid)
      .orderBy("updatedAt", "desc")
      .onSnapshot(
        (snap) => {
          const items = snap.docs.map((d) => this.mapDoc(d.id, d.data()));
          onData(items);
        },
        (err) => onError?.(err)
      );
  }

  async getById(uid: string, templateId: string): Promise<Template | null> {
    assertUid(uid);
    if (!templateId) throw new Error("templateId is required");

    const ref = this.templatesCol(uid).doc(templateId);
    const snap = await this.getDocSafe(ref);

    if (!snapExists(snap)) return null;
    return this.mapDoc(snap.id, snap.data() as any);
  }

  async create(uid: string, template: Omit<Template, "id">): Promise<string> {
    assertUid(uid);

    // ✅ ВАЖНО: client timestamp — чтобы orderBy(updatedAt) работал в офлайне
    const now = nowTs();

    const payload: TemplateDoc = {
      title: template.title?.trim() || "Шаблон",
      note: template.note ?? "",
      exerciseIds: Array.isArray(template.exerciseIds) ? template.exerciseIds : [],
      sets: Array.isArray(template.sets) ? template.sets : [],

      createdAt: now,
      updatedAt: now,

      createdAtServer: firestore.FieldValue.serverTimestamp(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    };

    const created = await this.templatesCol(uid).add(payload as any);
    return created.id;
  }

  async updateMeta(
    uid: string,
    templateId: string,
    patch: { title: string; note?: string }
  ): Promise<void> {
    assertUid(uid);
    if (!templateId) throw new Error("templateId is required");

    await this.templatesCol(uid).doc(templateId).update({
      title: patch.title,
      note: patch.note ?? "",
      updatedAt: nowTs(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    });
  }

  async updateStructure(
    uid: string,
    templateId: string,
    patch: { exerciseIds: string[]; sets: WorkoutSet[] }
  ): Promise<void> {
    assertUid(uid);
    if (!templateId) throw new Error("templateId is required");

    await this.templatesCol(uid).doc(templateId).update({
      exerciseIds: Array.isArray(patch.exerciseIds) ? patch.exerciseIds : [],
      sets: Array.isArray(patch.sets) ? patch.sets : [],
      updatedAt: nowTs(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    });
  }

  async delete(uid: string, templateId: string): Promise<void> {
    assertUid(uid);
    if (!templateId) throw new Error("templateId is required");

    await this.templatesCol(uid).doc(templateId).delete();
  }
}

export default { FirestoreTemplatesRepository };
