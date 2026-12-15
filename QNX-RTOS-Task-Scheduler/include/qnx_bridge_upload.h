#ifndef QNX_BRIDGE_UPLOAD_H
#define QNX_BRIDGE_UPLOAD_H

/*
 * Upload a completed scheduler CSV log to the Windows-side local bridge.
 * Returns 0 when the bridge returns HTTP 201; returns -1 on failure.
 */
int qnx_bridge_upload_csv(const char *host_ip,
                          unsigned short port,
                          const char *csv_path);

#endif
