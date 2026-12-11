import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import { logger } from '../utils/logger';

/**
 * Represents a single entry parsed from a ZIP archive.
 */
export interface ZipEntry {
    /**
     * File name of the entry.
     */
    name: string;

    /**
     * Decompressed UTF-8 content of the entry.
     */
    content: string;
}

/**
 * Parse a ZIP buffer and return file entries with their decompressed content.
 * Supports stored (method 0) and deflated (method 8) compression.
 *
 * @param buffer ZIP file buffer.
 *
 * @returns Array of entries with name and UTF-8 decoded content.
 */
export function readZipEntries(buffer: Buffer): ZipEntry[] {
    const EOCD_SIG = 0x06054b50;
    const CD_SIG = 0x02014b50;
    const LOCAL_SIG = 0x04034b50;
    const COMPRESSION_STORED = 0;
    const COMPRESSION_DEFLATED = 8;
    const entries: ZipEntry[] = [];

    for (let i = buffer.length - 22; i >= 0; i -= 1) {
        if (buffer.readUInt32LE(i) === EOCD_SIG) {
            const cdOffset = buffer.readUInt32LE(i + 16);
            const cdSize = buffer.readUInt32LE(i + 12);
            let pos = cdOffset;
            while (pos < cdOffset + cdSize && pos < buffer.length) {
                if (buffer.readUInt32LE(pos) !== CD_SIG) {
                    break;
                }
                const compressionMethod = buffer.readUInt16LE(pos + 10);
                const compressedSize = buffer.readUInt32LE(pos + 20);
                const fileNameLength = buffer.readUInt16LE(pos + 28);
                const extraLength = buffer.readUInt16LE(pos + 30);
                const commentLength = buffer.readUInt16LE(pos + 32);
                const localHeaderOffset = buffer.readUInt32LE(pos + 42);
                const fileName = buffer.subarray(pos + 46, pos + 46 + fileNameLength).toString('utf8');
                if (buffer.readUInt32LE(localHeaderOffset) === LOCAL_SIG) {
                    const localFileNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
                    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
                    const dataStart = localHeaderOffset + 30 + localFileNameLen + localExtraLen;
                    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);
                    let content: string;
                    if (compressionMethod === COMPRESSION_STORED) {
                        content = compressedData.toString('utf8');
                    } else if (compressionMethod === COMPRESSION_DEFLATED) {
                        content = zlib.inflateRawSync(compressedData).toString('utf8');
                    } else {
                        throw new Error(
                            `Unsupported ZIP compression method ${compressionMethod} for entry "${fileName}"`,
                        );
                    }
                    entries.push({ name: fileName, content });
                }
                pos += 46 + fileNameLength + extraLength + commentLength;
            }
            break;
        }
    }

    return entries;
}

/**
 * Read a ZIP archive and return the domain list from the entry matching the given filename suffix.
 * Each non-empty trimmed line in the entry is treated as a domain.
 *
 * @param zipPath Absolute path to the ZIP file.
 * @param filenameSuffix Filename suffix to look for (e.g. '.general.txt').
 *
 * @returns Array of domain strings; empty array if the entry is not found.
 */
export function getDomainsFromZip(zipPath: string, filenameSuffix: string): string[] {
    const buf = fs.readFileSync(zipPath);
    const entries = readZipEntries(buf);
    logger.info(`ZIP entries in "${path.basename(zipPath)}": ${JSON.stringify(entries.map((entry) => entry.name))}`);
    const entry = entries.find((zipEntry) => zipEntry.name.endsWith(filenameSuffix));
    if (!entry) {
        logger.warn(`No entry ending with "${filenameSuffix}" found in zip`);

        return [];
    }
    const domains = entry.content.split('\n').map((line) => line.trim()).filter(Boolean);
    logger.info(`Domains from "${entry.name}" (${domains.length} total): ${JSON.stringify(domains)}`);

    return domains;
}
