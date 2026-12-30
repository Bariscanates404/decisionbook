// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The report page's small pieces (core/bugpage): a text made safe for HTML, the link to a file in a record's folder, a size.
const ESCAPED = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** A text as HTML shows it, in an element or in an attribute: & < > " ' escaped; none is an empty text. */
const pageEsc = (value) => [...String(value ?? '')].map((char) => ESCAPED[char] ?? char).join('');
/** The link to `file` in the record's folder `dir` (relative, '/'-separated): each part percent-encoded, then safe for an attribute. */
const pageHref = (dir, file) => pageEsc([...String(dir).split('/'), String(file)].filter(Boolean).map(encodeURIComponent).join('/'));
/** A size in bytes as a person reads it: whole KB under a megabyte, else MB with one decimal. */
const pageSize = (bytes) => (bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

module.exports = { pageEsc, pageHref, pageSize };
