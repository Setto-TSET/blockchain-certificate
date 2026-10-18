import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const id = (s: string) => ethers.id(s);
const NOT_FOUND = 0n, VERIFIED = 1n, REVOKED = 2n;

async function deploy() {
  const [owner, issuer, other] = await ethers.getSigners();
  const registry = await ethers.deployContract("CertificateRegistry");
  await registry.approveIssuer(issuer.address);
  return { registry, owner, issuer, other };
}

async function deployWithCert() {
  const ctx = await deploy();
  await ctx.registry.issueCertificate(id("c1"), id("h1"), "cid1", ctx.issuer.address, id("s1"));
  return ctx;
}

function batch(n: number, prefix = "b") {
  const r = [...Array(n).keys()];
  return {
    uids: r.map((i) => id(`${prefix}uid${i}`)),
    hashes: r.map((i) => id(`${prefix}hash${i}`)),
    cids: r.map((i) => `${prefix}cid${i}`),
    students: r.map((i) => id(`${prefix}s${i}`)),
  };
}

describe("CertificateRegistry", () => {
  describe("issuers", () => {
    it("owner approves and revokes with events", async () => {
      const { registry, other } = await loadFixture(deploy);
      await expect(registry.approveIssuer(other.address)).to.emit(registry, "IssuerApproved").withArgs(other.address);
      expect(await registry.approvedIssuers(other.address)).to.equal(true);
      await expect(registry.revokeIssuer(other.address)).to.emit(registry, "IssuerRevoked").withArgs(other.address);
      expect(await registry.approvedIssuers(other.address)).to.equal(false);
    });

    it("non-owner cannot approve or revoke", async () => {
      const { registry, other } = await loadFixture(deploy);
      await expect(registry.connect(other).approveIssuer(other.address))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
      await expect(registry.connect(other).revokeIssuer(other.address))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });

    it("rejects zero address", async () => {
      const { registry } = await loadFixture(deploy);
      await expect(registry.approveIssuer(ethers.ZeroAddress)).to.be.revertedWith("zero issuer");
    });
  });

  describe("issueCertificate", () => {
    it("issues and emits", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      await expect(registry.issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, id("s1")))
        .to.emit(registry, "CertificateIssued").withArgs(id("c1"), issuer.address, id("h1"), "cid1");
      expect(await registry.hashToCertUid(id("h1"))).to.equal(id("c1"));
    });

    it("reverts on duplicate certUid", async () => {
      const { registry, issuer } = await loadFixture(deployWithCert);
      await expect(registry.issueCertificate(id("c1"), id("h2"), "x", issuer.address, id("s1"))).to.be.revertedWith("exists");
    });

    it("reverts on duplicate docHash", async () => {
      const { registry, issuer } = await loadFixture(deployWithCert);
      await expect(registry.issueCertificate(id("c2"), id("h1"), "x", issuer.address, id("s1"))).to.be.revertedWith("hash exists");
    });

    it("reverts on zero certUid or docHash", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      await expect(registry.issueCertificate(ethers.ZeroHash, id("h"), "x", issuer.address, id("s"))).to.be.revertedWith("zero key");
      await expect(registry.issueCertificate(id("c"), ethers.ZeroHash, "x", issuer.address, id("s"))).to.be.revertedWith("zero key");
    });

    it("reverts when issuer is not approved", async () => {
      const { registry, other } = await loadFixture(deploy);
      await expect(registry.issueCertificate(id("c1"), id("h1"), "x", other.address, id("s1"))).to.be.revertedWith("issuer not approved");
    });

    it("reverts when caller is not owner", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      await expect(registry.connect(issuer).issueCertificate(id("c1"), id("h1"), "x", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });
  });

  describe("revokeCertificate", () => {
    it("revokes and emits", async () => {
      const { registry } = await loadFixture(deployWithCert);
      await expect(registry.revokeCertificate(id("c1"), "typo")).to.emit(registry, "CertificateRevoked").withArgs(id("c1"), "typo");
      const [, c] = await registry.verify(id("c1"));
      expect(c.revoked).to.equal(true);
      expect(c.revokeReason).to.equal("typo");
      expect(c.revokedAt).to.be.greaterThan(0n);
    });

    it("reverts when already revoked", async () => {
      const { registry } = await loadFixture(deployWithCert);
      await registry.revokeCertificate(id("c1"), "x");
      await expect(registry.revokeCertificate(id("c1"), "x")).to.be.revertedWith("already revoked");
    });

    it("reverts when certificate does not exist", async () => {
      const { registry } = await loadFixture(deploy);
      await expect(registry.revokeCertificate(id("nope"), "x")).to.be.revertedWith("not found");
    });

    it("reverts when caller is not owner", async () => {
      const { registry, other } = await loadFixture(deployWithCert);
      await expect(registry.connect(other).revokeCertificate(id("c1"), "x"))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });
  });

  describe("verify / verifyByHash", () => {
    it("0 when not found", async () => {
      const { registry } = await loadFixture(deploy);
      expect((await registry.verify(id("nope")))[0]).to.equal(NOT_FOUND);
      expect((await registry.verifyByHash(id("nope")))[0]).to.equal(NOT_FOUND);
    });

    it("1 when valid, with stored fields", async () => {
      const { registry, issuer } = await loadFixture(deployWithCert);
      const [status, c] = await registry.verify(id("c1"));
      expect(status).to.equal(VERIFIED);
      expect([c.docHash, c.ipfsCid, c.issuer, c.studentIdHash]).to.deep.equal([id("h1"), "cid1", issuer.address, id("s1")]);
      expect((await registry.verifyByHash(id("h1")))[0]).to.equal(VERIFIED);
    });

    it("2 when certificate revoked", async () => {
      const { registry } = await loadFixture(deployWithCert);
      await registry.revokeCertificate(id("c1"), "x");
      expect((await registry.verify(id("c1")))[0]).to.equal(REVOKED);
      expect((await registry.verifyByHash(id("h1")))[0]).to.equal(REVOKED);
    });

    it("2 when issuer revoked, 1 again after re-approval", async () => {
      const { registry, issuer } = await loadFixture(deployWithCert);
      await registry.revokeIssuer(issuer.address);
      expect((await registry.verify(id("c1")))[0]).to.equal(REVOKED);
      expect((await registry.verifyByHash(id("h1")))[0]).to.equal(REVOKED);
      await registry.approveIssuer(issuer.address);
      expect((await registry.verify(id("c1")))[0]).to.equal(VERIFIED);
    });
  });

  describe("issueBatch", () => {
    it("issues 50 in one transaction", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const b = batch(50);
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students)).to.emit(registry, "CertificateIssued");
      for (const i of [0, 49]) expect((await registry.verify(b.uids[i]))[0]).to.equal(VERIFIED);
    });

    it("reverts on empty or more than 50", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      await expect(registry.issueBatch([], [], [], issuer.address, [])).to.be.revertedWith("bad batch size");
      const b = batch(51);
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students)).to.be.revertedWith("bad batch size");
    });

    it("reverts when array lengths differ", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const b = batch(3);
      await expect(registry.issueBatch(b.uids, b.hashes.slice(1), b.cids, issuer.address, b.students)).to.be.revertedWith("length mismatch");
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids.slice(1), issuer.address, b.students)).to.be.revertedWith("length mismatch");
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students.slice(1))).to.be.revertedWith("length mismatch");
    });

    it("reverts whole batch on a duplicate", async () => {
      const { registry, issuer } = await loadFixture(deploy);
      const b = batch(3);
      b.hashes[2] = b.hashes[0];
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students)).to.be.revertedWith("hash exists");
      expect((await registry.verify(b.uids[0]))[0]).to.equal(NOT_FOUND);
    });

    it("reverts for unapproved issuer or non-owner", async () => {
      const { registry, issuer, other } = await loadFixture(deploy);
      const b = batch(2);
      await expect(registry.issueBatch(b.uids, b.hashes, b.cids, other.address, b.students)).to.be.revertedWith("issuer not approved");
      await expect(registry.connect(other).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });
  });
});
