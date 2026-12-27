/** Stops the request itself when the signal fires, where the client can do that. */
export function abortable<T extends object>(request: T, signal?: AbortSignal): T {
  if (!signal || !('abortSignal' in request)) return request;
  return (request as T & { abortSignal(value: AbortSignal): T }).abortSignal(signal);
}
