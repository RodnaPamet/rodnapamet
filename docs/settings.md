# Settings of a running server

The site reads these from its environment. Step 1.8 will read them in one place when the server starts.
Until then a missing one is noticed at the first request that needs it, and `/api/v1/ready` does not
answer "ready". Their values never belong in this repository.

| Setting               | What it is                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_DATABASE_URL`    | Address of the database for the role `rodnapamet_app`, which answers people's requests                                                 |
| `SYSTEM_DATABASE_URL` | The same for the role `rodnapamet_system`, for sign-in and the worker                                                                  |
| `RATE_LIMIT_SECRET`   | Only for the site. Long random text, the same on all servers. It hides who is behind a counter. A new one only sets the counters to 0. |

The site can be built without any of them. The worker needs the first two and does not start without them.
It ends by itself after `SIGTERM`, once the work it has begun is done; give it 30 seconds.
