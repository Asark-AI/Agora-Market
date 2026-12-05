import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';

let environment: RulesTestEnvironment;

const presenceRecord = () => {
  const now = Date.now();
  return {
    startedAt: now,
    lastSeen: now,
    pageViewedAt: now,
    page: 'products',
  };
};

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-agora-presence-rules',
    database: {
      host: '127.0.0.1',
      port: 9000,
      rules: await readFile(new URL('../database.rules.json', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await environment.cleanup();
});

beforeEach(async () => {
  await environment.clearDatabase();
});

test('a signed-in user can write and read only their own presence record', async () => {
  const userA = environment.authenticatedContext('user-a').database();
  const userB = environment.authenticatedContext('user-b').database();
  const userARef = userA.ref('marketplaceTelemetry/presence/user-a');

  await assertSucceeds(userARef.set(presenceRecord()));
  await assertSucceeds(userARef.once('value'));
  await assertFails(userB.ref('marketplaceTelemetry/presence/user-a').once('value'));
  await assertFails(userB.ref('marketplaceTelemetry/presence/user-a').set(presenceRecord()));
});

test('anonymous clients cannot create presence and extra fields are rejected', async () => {
  const anonymous = environment.unauthenticatedContext().database();
  await assertFails(anonymous.ref('marketplaceTelemetry/presence/user-a').set(presenceRecord()));

  const user = environment.authenticatedContext('user-a').database();
  await assertFails(user.ref('marketplaceTelemetry/presence/user-a').set({
    ...presenceRecord(),
    email: 'private@example.test',
  }));
  await assertFails(user.ref('marketplaceTelemetry/presence/user-a').set({
    ...presenceRecord(),
    page: 'private-order-id',
  }));
});

test('clients cannot list presence records or write outside the own-user path', async () => {
  const user = environment.authenticatedContext('user-a').database();
  await assertFails(user.ref('marketplaceTelemetry/presence').once('value'));
  await assertFails(user.ref('marketplaceTelemetry/presence/user-b').set(presenceRecord()));
});
