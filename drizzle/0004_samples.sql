-- Replace the old third-party sample videos with the vertical sample clips served from /samples.
UPDATE "episode" SET "video_url" = '/samples/clip-' || (("number" % 6) + 1) || '.mp4', "duration_sec" = 15 WHERE "video_url" LIKE '%gtv-videos-bucket%';
