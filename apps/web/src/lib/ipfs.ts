/**
 * Page that fetches a file from the IPFS network inside the reader's own browser: proof that the file is there without us.
 * The ordinary public gateways refuse PDFs (D-098), so the app itself never loads a file this way.
 */
export const ipfsUrl = (cid: string) => `https://inbrowser.link/ipfs/${encodeURIComponent(cid)}`
