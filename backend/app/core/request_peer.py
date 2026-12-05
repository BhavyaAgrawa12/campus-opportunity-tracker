import os
from ipaddress import ip_address

from fastapi import Request


def request_peer(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    if os.getenv("RENDER", "").lower() == "true":
        # Use the last hop appended by public ingress; ignore earlier client input.
        forwarded = request.headers.getlist("x-forwarded-for")
        if forwarded:
            try:
                return str(ip_address(forwarded[-1].rsplit(",", 1)[-1].strip()))
            except ValueError:
                pass
    return peer
