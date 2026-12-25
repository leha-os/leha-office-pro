// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { writeFileSync } from 'node:fs';
import { DEFAULT_REGULATORY_BUNDLE } from '../src/domain/rules/defaultRules.ts';

const destination = process.argv[2];
if (!destination) throw new Error('Pass the destination JSON file.');
writeFileSync(destination, JSON.stringify(DEFAULT_REGULATORY_BUNDLE, null, 2) + '\n', 'utf8');
