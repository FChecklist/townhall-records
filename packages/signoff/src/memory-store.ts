import type { Invitation, RequestStatus, SignatureRow, SignoffRequest, SignoffStore } from "./types";

/** In-memory store, for tests and small tools. Single process only. */
export class MemoryStore implements SignoffStore {
  requests = new Map<string, SignoffRequest>();
  invitations = new Map<string, Invitation>(); // by tokenHash
  rows = new Map<string, SignatureRow[]>();

  async putRequest(r: SignoffRequest) { this.requests.set(r.id, structuredClone(r)); }
  async getRequest(id: string) {
    const r = this.requests.get(id);
    return r && structuredClone(r);
  }
  async setStatus(id: string, status: RequestStatus) {
    const r = this.requests.get(id);
    if (r) r.status = status;
  }
  async putInvitation(i: Invitation) { this.invitations.set(i.tokenHash, structuredClone(i)); }
  async getInvitationByTokenHash(h: string) {
    const i = this.invitations.get(h);
    return i && structuredClone(i);
  }
  async listInvitations(requestId: string) {
    return [...this.invitations.values()].filter((i) => i.requestId === requestId).map((i) => structuredClone(i));
  }
  async claimInvitation(tokenHash: string, to: "used" | "declined") {
    const i = this.invitations.get(tokenHash);
    if (!i || i.state !== "pending") return false;
    i.state = to;
    return true;
  }
  async addWrongAttempt(tokenHash: string) {
    const i = this.invitations.get(tokenHash);
    if (!i) return undefined;
    i.attempts += 1;
    if (i.attempts >= i.maxAttempts && i.state === "pending") i.state = "locked";
    return structuredClone(i);
  }
  async appendRow(row: SignatureRow) {
    const req = this.requests.get(row.requestId);
    if (!req) return false;
    if (row.prevHash !== req.headHash || row.seq !== req.rowCount) return false;
    const list = this.rows.get(row.requestId) ?? [];
    list.push(structuredClone(row));
    this.rows.set(row.requestId, list);
    req.headHash = row.hash;
    req.rowCount += 1;
    return true;
  }
  async listRows(requestId: string) {
    return (this.rows.get(requestId) ?? []).map((r) => structuredClone(r));
  }
}
