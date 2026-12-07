"use client";

import { useParams } from "next/navigation";
import PenilaianGuruMapelView from "../../PenilaianGuruMapelView";

export default function PenilaianKelasPage() {
  const { plotingId, kelasId } = useParams();
  return (
    <PenilaianGuruMapelView
      step="penilaian"
      plotingId={plotingId}
      kelasId={kelasId}
    />
  );
}
