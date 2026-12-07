"use client";

import { useParams } from "next/navigation";
import PenilaianGuruMapelView from "../PenilaianGuruMapelView";

export default function PilihKelasPage() {
  const { plotingId } = useParams();
  return <PenilaianGuruMapelView step="kelas" plotingId={plotingId} />;
}
