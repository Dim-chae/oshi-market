"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/Card";
import { supabase } from "@/lib/supabase";

type Review = { rating: number; body: string | null };

// 구매확정한 구매자: 후기 한 번
export function ReviewBox({ orderId }: { orderId: string }) {
  const [review, setReview] = useState<Review | null | undefined>(undefined);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    supabase
      .from("reviews")
      .select("rating, body")
      .eq("order_id", orderId)
      .maybeSingle<Review>()
      .then(({ data }) => setReview(data));
  }, [orderId]);

  async function submit() {
    setError("");
    const { error } = await supabase.rpc("write_review", {
      p_order_id: orderId,
      p_rating: rating,
      p_body: body,
    });
    if (error) setError("등록 실패");
    else setReview({ rating, body: body.trim() || null });
  }

  if (review === undefined) return null;
  return (
    <Card>
      <h2 className="mb-2 text-[15px] font-bold">후기</h2>
      {review ? (
        <>
          <p className="text-point">
            {"★".repeat(review.rating)}
            <span className="text-line">{"★".repeat(5 - review.rating)}</span>
          </p>
          {review.body && <p className="mt-1 text-sm">{review.body}</p>}
        </>
      ) : (
        <>
          <div
            className="flex gap-1 text-2xl"
            role="radiogroup"
            aria-label="별점"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === rating}
                aria-label={`${n}점`}
                onClick={() => setRating(n)}
                className={n <= rating ? "text-point" : "text-line"}
              >
                ★
              </button>
            ))}
          </div>
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={100}
            placeholder="한 줄 후기 (선택)"
            className="mt-2 h-11 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink"
          />
          <button
            onClick={submit}
            className="mt-3 h-11 w-full rounded bg-accent text-sm font-bold text-white"
          >
            후기 등록
          </button>
          {error && (
            <p className="mt-2 text-center text-xs text-point">{error}</p>
          )}
        </>
      )}
    </Card>
  );
}
