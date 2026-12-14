// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract verbs' rows of the verb table (run/verbs): [the step (all `decisionbook.contract`), what does it, its text, a non-0 exit].
const contract = require('../steps/contract.cjs');
const { contractList, contractShow } = require('../steps/contractviews.cjs');
const owner = require('../steps/owner.cjs');
const { contractKey } = require('../steps/keyopen.cjs');
const { contractDraft } = require('../steps/draft.cjs');
const contractSaid = require('../core/text/contract.cjs');
const { draftText } = require('../core/text/contractcard.cjs');
const { listText, contractShownText } = require('../core/text/contractlevels.cjs');
const { contractTest, contractUnbind } = require('../steps/contracttests.cjs');
const { contractChecked } = require('../steps/contractcheck.cjs');
const { contractConfirm } = require('../steps/contractconfirm.cjs');
const { confirmedText } = require('../core/text/contractconfirm.cjs');
const { testBoundText, unboundText, checkedText } = require('../core/text/contracttests.cjs');

const CONTRACT = 'decisionbook.contract';
const CONTRACT_VERBS = {
  contractList: [CONTRACT, contractList, listText],
  contractShow: [CONTRACT, contractShow, contractShownText],
  contractCheck: [CONTRACT, contractChecked, checkedText, (o) => Number(o.code !== 'contracts-checked')],
  contractDiff: [CONTRACT, contract.contractDiff, contractSaid.diffText],
  contractDraft: [CONTRACT, contractDraft, draftText],
  contractOffline: [CONTRACT, contract.contractOffline, contractSaid.offlineText],
  contractKey: [CONTRACT, contractKey, contractSaid.keyText],
  contractTrust: [CONTRACT, owner.contractTrust, contractSaid.trustText],
  contractPublish: [CONTRACT, owner.contractPublish, contractSaid.publishedText],
  contractAccept: [CONTRACT, owner.contractAccept, contractSaid.acceptedText],
  contractTest: [CONTRACT, contractTest, testBoundText],
  contractUnbind: [CONTRACT, contractUnbind, unboundText],
  contractConfirm: [CONTRACT, contractConfirm, confirmedText],
};

module.exports = { CONTRACT_VERBS };
