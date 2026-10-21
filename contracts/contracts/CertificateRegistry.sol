// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title CertificateRegistry - proof of issue/revocation for CertChain certificates.
/// @notice Custodial model (DECISIONS #3): the owner is the platform's system wallet and sends every
/// transaction on behalf of approved institutions. Only non-identifying values are stored (D-019).
contract CertificateRegistry is Ownable2Step {
    struct Certificate {
        bytes32 docHash;       // sha256 of the issued PDF
        bytes32 studentIdHash; // keccak256(student uuid) - no personal data on-chain
        address issuer;        // institution wallet (issuer+issuedAt+revoked share one slot)
        uint64 issuedAt;
        bool revoked;
        uint64 revokedAt;
        // The IPFS CID is not stored: a new storage slot costs ~111k gas on Sepolia (D-033). It lives in the
        // CertificateIssued event and the DB; docHash above still proves the file has not been swapped.
    }

    uint256 public constant MAX_BATCH = 50;

    mapping(address => bool) public approvedIssuers;
    mapping(bytes32 => Certificate) private certs;   // certUid => certificate
    mapping(bytes32 => bytes32) public hashToCertUid; // docHash => certUid

    event IssuerApproved(address indexed issuer);
    event IssuerRevoked(address indexed issuer);
    event CertificateIssued(bytes32 indexed certUid, address indexed issuer, bytes32 docHash, string ipfsCid);
    event CertificateRevoked(bytes32 indexed certUid);

    error ZeroValue();
    error IssuerNotApproved();
    error CertificateExists();
    error HashExists();
    error NotFound();
    error AlreadyRevoked();
    error BadBatch();
    error RenounceDisabled();

    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Renouncing would permanently lock the registry, so it is disabled.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    function approveIssuer(address issuer) external onlyOwner {
        if (issuer == address(0)) revert ZeroValue();
        approvedIssuers[issuer] = true;
        emit IssuerApproved(issuer);
    }

    /// @notice Revokes issuer approval. Re-approving the same issuer later restores all of its old
    /// certificates to status 1 (unless individually revoked).
    function revokeIssuer(address issuer) external onlyOwner {
        if (issuer == address(0)) revert ZeroValue();
        approvedIssuers[issuer] = false;
        emit IssuerRevoked(issuer);
    }

    function issueCertificate(
        bytes32 certUid,
        bytes32 docHash,
        string calldata ipfsCid,
        address issuer,
        bytes32 studentIdHash
    ) external onlyOwner {
        if (!approvedIssuers[issuer]) revert IssuerNotApproved();
        _issue(certUid, docHash, ipfsCid, issuer, studentIdHash);
    }

    function issueBatch(
        bytes32[] calldata certUids,
        bytes32[] calldata docHashes,
        string[] calldata cids,
        address issuer,
        bytes32[] calldata studentIdHashes
    ) external onlyOwner {
        uint256 n = certUids.length;
        if (n == 0 || n > MAX_BATCH || docHashes.length != n || cids.length != n || studentIdHashes.length != n) {
            revert BadBatch();
        }
        if (!approvedIssuers[issuer]) revert IssuerNotApproved();
        for (uint256 i = 0; i < n; i++) {
            _issue(certUids[i], docHashes[i], cids[i], issuer, studentIdHashes[i]);
        }
    }

    function revokeCertificate(bytes32 certUid) external onlyOwner {
        Certificate storage c = certs[certUid];
        if (c.issuedAt == 0) revert NotFound();
        if (c.revoked) revert AlreadyRevoked();
        c.revoked = true;
        c.revokedAt = uint64(block.timestamp);
        emit CertificateRevoked(certUid);
    }

    /// @return status 0 = not found, 1 = verified, 2 = revoked (certificate revoked or issuer no longer approved)
    function verify(bytes32 certUid) external view returns (uint8 status, Certificate memory c) {
        return _verify(certUid);
    }

    function verifyByHash(bytes32 docHash) external view returns (uint8 status, Certificate memory c) {
        return _verify(hashToCertUid[docHash]);
    }

    function _issue(bytes32 certUid, bytes32 docHash, string calldata ipfsCid, address issuer, bytes32 studentIdHash)
        private
    {
        if (certUid == bytes32(0) || docHash == bytes32(0) || studentIdHash == bytes32(0) || bytes(ipfsCid).length == 0) {
            revert ZeroValue();
        }
        if (certs[certUid].issuedAt != 0) revert CertificateExists();
        if (hashToCertUid[docHash] != bytes32(0)) revert HashExists();
        certs[certUid] = Certificate(docHash, studentIdHash, issuer, uint64(block.timestamp), false, 0);
        hashToCertUid[docHash] = certUid;
        emit CertificateIssued(certUid, issuer, docHash, ipfsCid);
    }

    function _verify(bytes32 certUid) private view returns (uint8 status, Certificate memory c) {
        c = certs[certUid];
        if (c.issuedAt == 0) return (0, c);
        if (c.revoked || !approvedIssuers[c.issuer]) return (2, c);
        return (1, c);
    }
}