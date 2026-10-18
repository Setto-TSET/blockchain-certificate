// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Custodial registry: the owner (system wallet) writes on behalf of approved issuers (DECISIONS #3).
contract CertificateRegistry is Ownable {
    struct Certificate {
        bytes32 docHash;        // sha256 of the PDF
        string  ipfsCid;
        address issuer;
        bytes32 studentIdHash;  // keccak256(student uuid), never raw personal data
        uint64  issuedAt;
        bool    revoked;
        uint64  revokedAt;
        string  revokeReason;
    }

    uint256 public constant MAX_BATCH = 50;

    mapping(address => bool)        public approvedIssuers;
    mapping(bytes32 => Certificate) private certs;          // certUid => cert
    mapping(bytes32 => bytes32)     public hashToCertUid;   // docHash => certUid

    event IssuerApproved(address indexed issuer);
    event IssuerRevoked(address indexed issuer);
    event CertificateIssued(bytes32 indexed certUid, address indexed issuer, bytes32 docHash, string ipfsCid);
    event CertificateRevoked(bytes32 indexed certUid, string reason);

    constructor() Ownable(msg.sender) {}

    function approveIssuer(address issuer) external onlyOwner {
        require(issuer != address(0), "zero issuer");
        approvedIssuers[issuer] = true;
        emit IssuerApproved(issuer);
    }

    function revokeIssuer(address issuer) external onlyOwner {
        approvedIssuers[issuer] = false;
        emit IssuerRevoked(issuer);
    }

    function issueCertificate(bytes32 certUid, bytes32 docHash, string calldata ipfsCid,
                              address issuer, bytes32 studentIdHash) external onlyOwner {
        require(approvedIssuers[issuer], "issuer not approved");
        _issue(certUid, docHash, ipfsCid, issuer, studentIdHash);
    }

    /// @dev All-or-nothing: any invalid entry reverts the whole batch.
    function issueBatch(bytes32[] calldata certUids, bytes32[] calldata docHashes, string[] calldata cids,
                        address issuer, bytes32[] calldata studentIdHashes) external onlyOwner {
        uint256 n = certUids.length;
        require(n > 0 && n <= MAX_BATCH, "bad batch size");
        require(docHashes.length == n && cids.length == n && studentIdHashes.length == n, "length mismatch");
        require(approvedIssuers[issuer], "issuer not approved");
        for (uint256 i = 0; i < n; i++) {
            _issue(certUids[i], docHashes[i], cids[i], issuer, studentIdHashes[i]);
        }
    }

    function revokeCertificate(bytes32 certUid, string calldata reason) external onlyOwner {
        Certificate storage c = certs[certUid];
        require(c.issuedAt != 0, "not found");
        require(!c.revoked, "already revoked");
        c.revoked = true;
        c.revokedAt = uint64(block.timestamp);
        c.revokeReason = reason;
        emit CertificateRevoked(certUid, reason);
    }

    /// @return status 0 = not found, 1 = verified, 2 = revoked (certificate or its issuer)
    function verify(bytes32 certUid) external view returns (uint8 status, Certificate memory c) {
        return _verify(certUid);
    }

    function verifyByHash(bytes32 docHash) external view returns (uint8 status, Certificate memory c) {
        return _verify(hashToCertUid[docHash]);
    }

    // bytes32(0) is the "not found" sentinel in hashToCertUid, so neither key may be zero.
    function _issue(bytes32 certUid, bytes32 docHash, string calldata ipfsCid,
                    address issuer, bytes32 studentIdHash) private {
        require(certUid != bytes32(0) && docHash != bytes32(0), "zero key");
        require(certs[certUid].issuedAt == 0, "exists");
        require(hashToCertUid[docHash] == bytes32(0), "hash exists");
        certs[certUid] = Certificate(docHash, ipfsCid, issuer, studentIdHash, uint64(block.timestamp), false, 0, "");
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
