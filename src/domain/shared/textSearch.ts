// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
export function literalSearch(query: string, matchCase = false) {
  return query ? new RegExp(query.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'), matchCase ? 'gu' : 'giu') : undefined;
}

export function findTextMatches(text: string, query: string, matchCase = false) {
  const expression = literalSearch(query, matchCase);
  return expression ? [...text.matchAll(expression)].map((match) => ({ start: match.index, length: match[0].length })) : [];
}
