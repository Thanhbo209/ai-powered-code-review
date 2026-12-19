import "server-only";

// Keep provider request details out of application logs.
export const githubLogger = { debug() {}, info() {}, warn() {}, error() {} };
