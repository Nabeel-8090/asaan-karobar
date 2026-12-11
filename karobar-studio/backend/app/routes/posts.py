from fastapi import APIRouter, HTTPException, Query, status

from app.models.post import (
    get_post_by_id,
    list_posts,
    update_post_content,
    update_post_status,
)
from app.schemas.post import PostResponse, PostStatusUpdateRequest, PostUpdateRequest

router = APIRouter(prefix="/api/posts", tags=["posts"])


@router.get("", response_model=list[PostResponse])
def get_posts(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
) -> list[dict]:
    return list_posts(status=status_filter, q=q)


@router.get("/{post_id}", response_model=PostResponse)
def get_single_post(post_id: str) -> dict:
    post = get_post_by_id(post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return post


@router.put("/{post_id}", response_model=PostResponse)
def edit_post(post_id: str, payload: PostUpdateRequest) -> dict:
    updated = update_post_content(
        post_id=post_id,
        headline=payload.headline,
        caption=payload.caption,
        hashtags=payload.hashtags,
        image_prompt=payload.image_prompt,
    )
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return updated


@router.patch("/{post_id}/status", response_model=PostResponse)
def change_post_status(post_id: str, payload: PostStatusUpdateRequest) -> dict:
    updated = update_post_status(post_id=post_id, status=payload.status)
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return updated
