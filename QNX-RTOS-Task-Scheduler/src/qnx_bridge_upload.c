#include "../include/qnx_bridge_upload.h"
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <signal.h>

#define HTTP_RESPONSE_SIZE 1024

static int send_all_bytes(int fd, const char *data, size_t length)
{
    size_t sent = 0;

    while (sent < length)
    {
        ssize_t n = send(fd, data + sent, length - sent, 0);
        if (n < 0)
        {
            if (errno == EINTR)
                continue;
            return -1;
        }
        if (n == 0)
            return -1;

        sent += (size_t)n;
    }

    return 0;
}

int qnx_bridge_upload_csv(const char *host_ip,
                          unsigned short port,
                          const char *csv_path)
{
    FILE *fp;
    long file_size;
    char *body = NULL;
    char request_header[512];
    char response[HTTP_RESPONSE_SIZE];
    int fd = -1;
    struct sockaddr_in address;
    int result = -1;

    if (host_ip == NULL || csv_path == NULL)
        return -1;

    fp = fopen(csv_path, "rb");
    if (fp == NULL)
    {
        perror("QNX bridge: fopen");
        return -1;
    }

    if (fseek(fp, 0, SEEK_END) != 0)
        goto cleanup_file;

    file_size = ftell(fp);
    if (file_size <= 0)
    {
        fprintf(stderr, "QNX bridge: CSV file is empty or unreadable.\n");
        goto cleanup_file;
    }

    if (fseek(fp, 0, SEEK_SET) != 0)
        goto cleanup_file;

    body = (char *)malloc((size_t)file_size);
    if (body == NULL)
    {
        fprintf(stderr, "QNX bridge: memory allocation failed.\n");
        goto cleanup_file;
    }

    if (fread(body, 1, (size_t)file_size, fp) != (size_t)file_size)
    {
        fprintf(stderr, "QNX bridge: could not read complete CSV file.\n");
        goto cleanup_file;
    }

    fclose(fp);
    fp = NULL;

    if (snprintf(request_header, sizeof(request_header),
                 "POST /api/upload HTTP/1.1\r\n"
                 "Host: %s:%u\r\n"
                 "Content-Type: text/csv\r\n"
                 "X-File-Name: scheduler_log.csv\r\n"
                 "Content-Length: %ld\r\n"
                 "Connection: close\r\n"
                 "\r\n",
                 host_ip, (unsigned int)port, file_size)
        >= (int)sizeof(request_header))
    {
        fprintf(stderr, "QNX bridge: HTTP header is too long.\n");
        goto cleanup;
    }

    /* Prevent a closed peer from terminating the QNX process with SIGPIPE. */
    signal(SIGPIPE, SIG_IGN);

    fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0)
    {
        perror("QNX bridge: socket");
        goto cleanup;
    }

    memset(&address, 0, sizeof(address));
    address.sin_family = AF_INET;
    address.sin_port = htons(port);

    if (inet_pton(AF_INET, host_ip, &address.sin_addr) != 1)
    {
        fprintf(stderr, "QNX bridge: invalid IPv4 address: %s\n", host_ip);
        goto cleanup;
    }

    if (connect(fd, (struct sockaddr *)&address, sizeof(address)) < 0)
    {
        perror("QNX bridge: connect");
        goto cleanup;
    }

    if (send_all_bytes(fd, request_header, strlen(request_header)) != 0 ||
        send_all_bytes(fd, body, (size_t)file_size) != 0)
    {
        perror("QNX bridge: send");
        goto cleanup;
    }

    memset(response, 0, sizeof(response));
    (void)recv(fd, response, sizeof(response) - 1, 0);

    if (strstr(response, " 201 ") != NULL)
    {
        printf("QNX bridge: CSV uploaded successfully to %s:%u\n",
               host_ip, (unsigned int)port);
        result = 0;
    }
    else
    {
        fprintf(stderr, "QNX bridge: server response: %s\n", response);
    }

cleanup:
    if (fd >= 0)
        close(fd);
    free(body);
    return result;

cleanup_file:
    if (fp != NULL)
        fclose(fp);
    free(body);
    return -1;
}
