const { EventEmitter } = require('events');
const { randomUUID } = require('crypto');
const secureStorage = require('./secureStorage');

const DECISIONS = new Set(['allow-once', 'allow-session', 'always-allow', 'deny']);

class CapabilityManager extends EventEmitter {
  constructor(storagePath) {
    super();
    this.storagePath = storagePath;
    this.executors = new Map();
    this.operations = new Map();
    this.runtimeSteps = new Map();
    this.sessionGrants = new Set();
    this.alwaysGrants = new Set();
    this.load();
  }

  load() {
    if (!secureStorage.exists(this.storagePath)) return;
    const state = secureStorage.readJson(this.storagePath);
    this.alwaysGrants = new Set(state.alwaysGrants || []);
    for (const savedOperation of state.operations || []) {
      const operation = { ...savedOperation };
      if (operation.status === 'pending' || operation.status === 'running') {
        operation.status = 'expired';
        operation.permissionStatus = 'expired';
        operation.error = 'Application restarted before the operation completed';
        operation.timestamps.updatedAt = new Date().toISOString();
      }
      this.operations.set(operation.operationId, operation);
    }
  }

  persist() {
    secureStorage.writeJson(this.storagePath, {
      alwaysGrants: [...this.alwaysGrants],
      operations: [...this.operations.values()].slice(-100)
    });
  }

  register(capability, executor) {
    if (!/^[a-z][a-z0-9.-]+$/.test(capability) || typeof executor !== 'function') {
      throw new Error('Invalid capability registration');
    }
    this.executors.set(capability, executor);
  }

  async request({ source = 'desktop', capability, payload = null }) {
    return this.requestSequence({ source, steps: [{ capability, payload }] });
  }

  async requestSequence({ source = 'desktop', steps }) {
    if (!Array.isArray(steps) || steps.length === 0) throw new Error('Operation requires at least one step');
    for (const step of steps) {
      if (!step || !this.executors.has(step.capability)) throw new Error(`Unsupported capability: ${step?.capability}`);
    }

    const now = new Date().toISOString();
    const operation = {
      operationId: randomUUID(),
      source,
      status: 'pending',
      currentStep: 0,
      requiredCapability: steps[0].capability,
      permissionStatus: 'pending',
      result: null,
      error: null,
      timestamps: { createdAt: now, updatedAt: now, completedAt: null }
    };
    this.operations.set(operation.operationId, operation);
    this.runtimeSteps.set(operation.operationId, steps);
    this.persist();
    await this.continue(operation);
    return this.snapshot(operation);
  }

  async resolve(operationId, decision, source = 'desktop') {
    if (source !== 'desktop') throw new Error('Only the local desktop can resolve permissions');
    if (!DECISIONS.has(decision)) throw new Error('Invalid permission decision');

    const operation = this.operations.get(operationId);
    if (!operation) throw new Error('Operation not found');
    if (operation.status !== 'pending') return this.snapshot(operation);

    if (decision === 'deny') {
      operation.status = 'denied';
      operation.permissionStatus = 'denied';
      operation.error = 'Permission denied by user';
      this.finish(operation);
      return this.snapshot(operation);
    }

    if (decision === 'allow-session') this.sessionGrants.add(operation.requiredCapability);
    if (decision === 'always-allow') this.alwaysGrants.add(operation.requiredCapability);
    operation.permissionStatus = decision === 'allow-once' ? 'granted-once' : 'granted';
    this.persist();
    await this.executeCurrentStep(operation);
    return this.snapshot(operation);
  }

  revoke(capability) {
    this.sessionGrants.delete(capability);
    this.alwaysGrants.delete(capability);
    this.persist();
    return { capability, permissionStatus: 'revoked' };
  }

  getOperation(operationId) {
    const operation = this.operations.get(operationId);
    return operation ? this.snapshot(operation) : null;
  }

  listOperations() {
    return [...this.operations.values()].map(operation => this.snapshot(operation));
  }

  async continue(operation) {
    const granted = this.sessionGrants.has(operation.requiredCapability) || this.alwaysGrants.has(operation.requiredCapability);
    if (granted) {
      operation.permissionStatus = 'granted';
      await this.executeCurrentStep(operation);
      return;
    }
    this.persist();
    this.emit('permission-required', this.snapshot(operation));
  }

  async executeCurrentStep(operation) {
    const steps = this.runtimeSteps.get(operation.operationId);
    if (!steps) throw new Error('Operation execution context expired');
    const step = steps[operation.currentStep];
    operation.status = 'running';
    operation.timestamps.updatedAt = new Date().toISOString();
    this.persist();

    try {
      const result = await this.executors.get(step.capability)(step.payload, this.snapshot(operation));
      operation.result = result ?? null;
      const shouldStop = result?.found === true || operation.currentStep === steps.length - 1;
      if (shouldStop) {
        operation.status = 'completed';
        operation.permissionStatus = 'granted';
        this.runtimeSteps.delete(operation.operationId);
        this.finish(operation);
        return;
      }

      operation.currentStep += 1;
      operation.requiredCapability = steps[operation.currentStep].capability;
      operation.status = 'pending';
      operation.permissionStatus = 'pending';
      operation.timestamps.updatedAt = new Date().toISOString();
      await this.continue(operation);
    } catch (error) {
      operation.status = 'failed';
      operation.error = error.message;
      this.runtimeSteps.delete(operation.operationId);
      this.finish(operation);
    }
  }

  finish(operation) {
    operation.timestamps.updatedAt = new Date().toISOString();
    operation.timestamps.completedAt = operation.timestamps.updatedAt;
    this.runtimeSteps.delete(operation.operationId);
    this.persist();
    this.emit('operation-updated', this.snapshot(operation));
  }

  snapshot(operation) {
    return JSON.parse(JSON.stringify(operation));
  }
}

module.exports = { CapabilityManager };