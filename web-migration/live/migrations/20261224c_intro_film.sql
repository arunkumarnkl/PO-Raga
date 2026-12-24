INSERT INTO sales_gallery (id,description,venue,cuisine,style,course,owner)
VALUES ('ba6aa000-0000-4000-8000-000000000074','Welcome to Ragasaan · AI illustration','','','','Company intro','Ragasaan');
INSERT INTO proposal_media_info (id,source,asset,kind)
VALUES ('ba6aa000-0000-4000-8000-000000000074','AI','ragasaan-intro.mp4','video');
CREATE TABLE proposal_video_defaults (
 course TEXT PRIMARY KEY, media TEXT NOT NULL REFERENCES sales_gallery(id)
);
