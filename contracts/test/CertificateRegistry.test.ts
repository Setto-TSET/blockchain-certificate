import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

const id = (s: string) => ethers.id(s); // keccak256 of utf8 -> bytes32
const ZERO = ethers.ZeroHash;

async function deploy() {
  const [deployer, system, issuer, other] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("CertificateRegistry", deployer);
  const reg = await Registry.deploy(system.address);
  return { reg, deployer, system, issuer, other };
}

async function withIssuer() {
  const f = await deploy();
  await f.reg.connect(f.system).approveIssuer(f.issuer.address);
  return f;
}

async function withCert() {
  const f = await withIssuer();
  await f.reg.connect(f.system).issueCertificate(id("c1"), id("h1"), "cid1", f.issuer.address, id("s1"));
  return f;
}

describe("CertificateRegistry", () => {
  describe("ownership", () => {
    it("sets the owner from the constructor, not the deployer", async () => {
      const { reg, system } = await loadFixture(deploy);
      expect(await reg.owner()).to.equal(system.address);
    });
    it("rejects a zero owner", async () => {
      const Registry = await ethers.getContractFactory("CertificateRegistry");
      await expect(Registry.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(Registry, "OwnableInvalidOwner");
    });
  });

  describe("ownership transfer", () => {
    it("renounceOwnership always reverts and keeps the owner", async () => {
      const { reg, system } = await loadFixture(deploy);
      await expect(reg.connect(system).renounceOwnership()).to.be.revertedWithCustomError(reg, "RenounceDisabled");
      expect(await reg.owner()).to.equal(system.address);
    });
    it("two-step transfer: owner changes only after acceptOwnership", async () => {
      const { reg, system, other } = await loadFixture(deploy);
      await reg.connect(system).transferOwnership(other.address);
      expect(await reg.owner()).to.equal(system.address);
      await reg.connect(other).acceptOwnership();
      expect(await reg.owner()).to.equal(other.address);
    });
    it("a non-pending account cannot acceptOwnership", async () => {
      const { reg, system, issuer, other } = await loadFixture(deploy);
      await reg.connect(system).transferOwnership(other.address);
      await expect(reg.connect(issuer).acceptOwnership())
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
  });

  describe("issuers", () => {
    it("owner approves and revokes with events", async () => {
      const { reg, system, issuer } = await loadFixture(deploy);
      await expect(reg.connect(system).approveIssuer(issuer.address))
        .to.emit(reg, "IssuerApproved").withArgs(issuer.address);
      expect(await reg.approvedIssuers(issuer.address)).to.equal(true);
      await expect(reg.connect(system).revokeIssuer(issuer.address))
        .to.emit(reg, "IssuerRevoked").withArgs(issuer.address);
      expect(await reg.approvedIssuers(issuer.address)).to.equal(false);
    });
    it("non-owner (even the deployer) cannot approve or revoke", async () => {
      const { reg, deployer, issuer } = await loadFixture(deploy);
      await expect(reg.connect(deployer).approveIssuer(issuer.address))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
      await expect(reg.connect(deployer).revokeIssuer(issuer.address))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
    it("rejects the zero address", async () => {
      const { reg, system } = await loadFixture(deploy);
      await expect(reg.connect(system).approveIssuer(ethers.ZeroAddress))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
      await expect(reg.connect(system).revokeIssuer(ethers.ZeroAddress))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
  });

  describe("issueCertificate", () => {
    it("stores the certificate and emits", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, id("s1")))
        .to.emit(reg, "CertificateIssued").withArgs(id("c1"), issuer.address, id("h1"), "cid1");
      expect(await reg.hashToCertUid(id("h1"))).to.equal(id("c1"));
      const [status, c] = await reg.verify(id("c1"));
      expect(status).to.equal(1n);
      expect(c.docHash).to.equal(id("h1"));
      expect(c.ipfsCid).to.equal("cid1");
      expect(c.issuer).to.equal(issuer.address);
      expect(c.studentIdHash).to.equal(id("s1"));
      expect(c.revoked).to.equal(false);
    });
    it("reverts on duplicate certUid", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h2"), "cid2", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "CertificateExists");
    });
    it("reverts on duplicate docHash", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await expect(reg.connect(system).issueCertificate(id("c2"), id("h1"), "cid2", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "HashExists");
    });
    it("reverts for a non-approved issuer", async () => {
      const { reg, system, other } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "cid1", other.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "IssuerNotApproved");
    });
    it("reverts for a non-owner caller (even an approved issuer)", async () => {
      const { reg, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(issuer).issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
    it("reverts on empty ipfsCid", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
    it("reverts on zero studentIdHash", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(id("c1"), id("h1"), "cid1", issuer.address, ZERO))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
    it("reverts on zero certUid or docHash", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueCertificate(ZERO, id("h1"), "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
      await expect(reg.connect(system).issueCertificate(id("c1"), ZERO, "cid1", issuer.address, id("s1")))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
    });
  });

  describe("revokeCertificate", () => {
    it("revokes and emits", async () => {
      const { reg, system } = await loadFixture(withCert);
      await expect(reg.connect(system).revokeCertificate(id("c1")))
        .to.emit(reg, "CertificateRevoked").withArgs(id("c1"));
      const [status, c] = await reg.verify(id("c1"));
      expect(status).to.equal(2n);
      expect(c.revoked).to.equal(true);
      expect(c.revokedAt).to.be.greaterThan(0n);
    });
    it("reverts when already revoked", async () => {
      const { reg, system } = await loadFixture(withCert);
      await reg.connect(system).revokeCertificate(id("c1"));
      await expect(reg.connect(system).revokeCertificate(id("c1")))
        .to.be.revertedWithCustomError(reg, "AlreadyRevoked");
    });
    it("reverts for an unknown certificate", async () => {
      const { reg, system } = await loadFixture(withCert);
      await expect(reg.connect(system).revokeCertificate(id("nope")))
        .to.be.revertedWithCustomError(reg, "NotFound");
    });
    it("reverts for a non-owner", async () => {
      const { reg, issuer } = await loadFixture(withCert);
      await expect(reg.connect(issuer).revokeCertificate(id("c1")))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
  });

  describe("verify / verifyByHash", () => {
    it("returns 0 for unknown id and hash", async () => {
      const { reg } = await loadFixture(withCert);
      expect((await reg.verify(id("nope")))[0]).to.equal(0n);
      expect((await reg.verifyByHash(id("nope")))[0]).to.equal(0n);
    });
    it("returns 1 by hash for a valid certificate", async () => {
      const { reg } = await loadFixture(withCert);
      const [status, c] = await reg.verifyByHash(id("h1"));
      expect(status).to.equal(1n);
      expect(c.ipfsCid).to.equal("cid1");
    });
    it("returns 2 by hash after revocation", async () => {
      const { reg, system } = await loadFixture(withCert);
      await reg.connect(system).revokeCertificate(id("c1"));
      expect((await reg.verifyByHash(id("h1")))[0]).to.equal(2n);
    });
    it("returns 2 when the issuer loses approval", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      await reg.connect(system).revokeIssuer(issuer.address);
      expect((await reg.verify(id("c1")))[0]).to.equal(2n);
      expect((await reg.verifyByHash(id("h1")))[0]).to.equal(2n);
    });
  });

  describe("issueBatch", () => {
    const batch = (n: number, prefix = "b") => ({
      uids: Array.from({ length: n }, (_, i) => id(`${prefix}c${i}`)),
      hashes: Array.from({ length: n }, (_, i) => id(`${prefix}h${i}`)),
      cids: Array.from({ length: n }, (_, i) => "bafybeig" + i.toString().padStart(51, "0")),
      students: Array.from({ length: n }, (_, i) => id(`${prefix}s${i}`)),
    });

    it("issues 50 in one transaction", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(50);
      const tx = await reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students);
      await expect(tx).to.emit(reg, "CertificateIssued");
      const rc = await tx.wait();
      console.log("      issueBatch(50) gasUsed:", rc!.gasUsed.toString());
      expect(rc!.gasUsed).to.be.lessThan(15_000_000n);
      expect((await reg.verify(b.uids[49]!))[0]).to.equal(1n);
    });
    it("reverts the whole batch on a zero studentIdHash", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(3);
      b.students[1] = ZERO;
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "ZeroValue");
      expect((await reg.verify(b.uids[0]!))[0]).to.equal(0n);
    });
    it("rejects more than 50", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(51);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "BadBatch");
    });
    it("rejects empty and mismatched arrays", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      await expect(reg.connect(system).issueBatch([], [], [], issuer.address, []))
        .to.be.revertedWithCustomError(reg, "BadBatch");
      const b = batch(3);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes.slice(0, 2), b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "BadBatch");
    });
    it("rejects mismatched cids and studentIdHashes lengths", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(3);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids.slice(0, 2), issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "BadBatch");
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students.slice(0, 2)))
        .to.be.revertedWithCustomError(reg, "BadBatch");
    });
    it("reverts and stores nothing on a duplicate docHash within one batch", async () => {
      const { reg, system, issuer } = await loadFixture(withIssuer);
      const b = batch(3);
      b.hashes[2] = b.hashes[0]!;
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "HashExists");
      expect((await reg.verify(b.uids[0]!))[0]).to.equal(0n);
    });
    it("reverts the whole batch when one item is a duplicate", async () => {
      const { reg, system, issuer } = await loadFixture(withCert);
      const b = batch(3);
      b.hashes[2] = id("h1"); // already issued
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "HashExists");
      expect((await reg.verify(b.uids[0]!))[0]).to.equal(0n);
    });
    it("rejects a non-approved issuer and a non-owner caller", async () => {
      const { reg, system, issuer, other } = await loadFixture(withIssuer);
      const b = batch(2);
      await expect(reg.connect(system).issueBatch(b.uids, b.hashes, b.cids, other.address, b.students))
        .to.be.revertedWithCustomError(reg, "IssuerNotApproved");
      await expect(reg.connect(issuer).issueBatch(b.uids, b.hashes, b.cids, issuer.address, b.students))
        .to.be.revertedWithCustomError(reg, "OwnableUnauthorizedAccount");
    });
  });
});