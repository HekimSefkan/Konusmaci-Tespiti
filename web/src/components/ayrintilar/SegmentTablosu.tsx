import { useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import type { KonusmaciBilgisi, Segment, Sonuc } from "@/api/sozlesme";
import type { SesMotoru } from "@/lib/oynatici";
import { segmentleriSirala, sureYazisi, zamanEtiketi } from "@/lib/konusma";
import { KonusmaciAdi } from "./KonusmaciAdi";

interface SegmentTablosuProps {
  analizKimligi: string;
  segmentler: readonly Segment[];
  konusmacilar: readonly KonusmaciBilgisi[];
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  aktifIndeks: number;
  onSonucGuncelle: (sonuc: Sonuc) => void;
}

export function SegmentTablosu({
  analizKimligi,
  segmentler,
  konusmacilar,
  motor,
  renkBul,
  aktifIndeks,
  onSonucGuncelle,
}: SegmentTablosuProps) {
  const kaydirmaRef = useRef<HTMLDivElement>(null);
  const [arama, setArama] = useState("");
  const [sirala, setSirala] = useState<SortingState>([{ id: "bas", desc: false }]);
  const siraliSegmentler = useMemo(() => segmentleriSirala(segmentler), [segmentler]);
  const kisiHaritasi = useMemo(
    () => new Map(konusmacilar.map((kisi) => [kisi.kod, kisi])),
    [konusmacilar]
  );
  const columns = useMemo<ColumnDef<Segment>[]>(
    () => [
      {
        id: "speaker",
        accessorFn: (segment) => segment.kod,
        header: "Konuşmacı",
        filterFn: (row, _columnId, value) =>
          !value || value === row.original.kod,
        sortingFn: (a, b) =>
          (kisiHaritasi.get(a.original.kod)?.ad ?? a.original.kod).localeCompare(
            kisiHaritasi.get(b.original.kod)?.ad ?? b.original.kod,
            "tr"
          ),
        cell: ({ row }) => {
          const kisi = kisiHaritasi.get(row.original.kod);
          if (!kisi) return row.original.kod;
          return (
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: renkBul(kisi.kod) }}
              />
              <KonusmaciAdi
                analizKimligi={analizKimligi}
                konusmaci={kisi}
                onSonucGuncelle={onSonucGuncelle}
              />
            </span>
          );
        },
      },
      {
        id: "bas",
        accessorKey: "bas",
        header: "Başlangıç",
        cell: ({ getValue }) => (
          <span className="font-mono-tabular">{zamanEtiketi(getValue<number>())}</span>
        ),
      },
      {
        id: "bit",
        accessorKey: "bit",
        header: "Bitiş",
        cell: ({ getValue }) => (
          <span className="font-mono-tabular">{zamanEtiketi(getValue<number>())}</span>
        ),
      },
      {
        id: "duration",
        accessorFn: (segment) => segment.bit - segment.bas,
        header: "Süre",
        cell: ({ getValue }) => (
          <span className="tabular-nums">{sureYazisi(getValue<number>())}</span>
        ),
      },
    ],
    [analizKimligi, kisiHaritasi, onSonucGuncelle, renkBul]
  );
  const table = useReactTable({
    data: siraliSegmentler,
    columns,
    state: { globalFilter: arama, sorting: sirala },
    onGlobalFilterChange: setArama,
    onSortingChange: setSirala,
    globalFilterFn: (row, _columnId, value) => {
      const sozcuk = String(value).toLocaleLowerCase("tr").trim();
      const kisi = kisiHaritasi.get(row.original.kod);
      const aranabilir = [
        row.original.kod,
        kisi?.ad,
        zamanEtiketi(row.original.bas),
        zamanEtiketi(row.original.bit),
        String(row.original.bas),
        String(row.original.bit),
        String(row.original.bit - row.original.bas),
      ]
        .join(" ")
        .toLocaleLowerCase("tr");
      return aranabilir.includes(sozcuk);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const rows = table.getRowModel().rows;
  const sanal = useVirtualizer({
    count: rows.length,
    getScrollElement: () => kaydirmaRef.current,
    initialRect: { width: 590, height: 320 },
    estimateSize: () => 52,
    overscan: 10,
  });
  const gorunenSatirlar = sanal.getVirtualItems();
  const sanalSatirlar =
    gorunenSatirlar.length > 0
      ? gorunenSatirlar
      : rows.slice(0, 20).map((_row, index) => ({
          index,
          size: 52,
          start: index * 52,
        }));

  const satiriCal = (rowIndex: number) => {
    const segment = rows[rowIndex]?.original;
    if (segment) void motor.parcayiCal(segment.bas, segment.bit);
  };

  return (
    <section aria-labelledby="segment-tablosu-baslik" className="space-y-3">
      <div>
        <h3 id="segment-tablosu-baslik" className="text-base font-semibold text-[var(--studio-fg)]">
          Konuşma bölümleri
        </h3>
        <p className="text-xs text-[var(--studio-fg-muted)]">
          Ada tıklayarak düzenleyin; satırı seçerek o bölümden dinleyin.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="relative block">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--studio-fg-subtle)]"
          />
          <input
            aria-label="Bölümlerde ara"
            type="search"
            value={arama}
            onChange={(olay) => setArama(olay.target.value)}
            placeholder="Ad, kod veya zaman"
            className="h-10 w-full rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 pl-9 pr-3 text-sm text-[var(--studio-fg)] placeholder:text-[var(--studio-fg-subtle)] focus-visible:outline"
          />
        </label>
        <label className="sr-only" htmlFor="konusmaci-filtresi">
          Konuşmacıya göre süz
        </label>
        <select
          id="konusmaci-filtresi"
          aria-label="Konuşmacıya göre süz"
          value={(table.getColumn("speaker")?.getFilterValue() as string) ?? ""}
          onChange={(olay) =>
            table.getColumn("speaker")?.setFilterValue(olay.target.value || undefined)
          }
          className="h-10 min-w-0 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)] px-3 text-sm text-[var(--studio-fg)]"
        >
          <option value="">Tüm konuşmacılar</option>
          {konusmacilar.map((kisi) => (
            <option key={kisi.kod} value={kisi.kod}>
              {kisi.ad}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--studio-border)]">
        <div className="min-w-[400px] sm:min-w-[590px]">
          <div
            role="table"
            aria-label="Konuşma segmentleri"
            aria-rowcount={rows.length + 1}
          >
            <div role="rowgroup">
              {table.getHeaderGroups().map((group) => (
                <div
                  key={group.id}
                  role="row"
                  className="grid grid-cols-[minmax(112px,2fr)_minmax(84px,1.3fr)_minmax(64px,1fr)_minmax(64px,1fr)] gap-x-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/60 px-3 text-left text-xs font-semibold text-[var(--studio-fg-muted)]"
                >
                  {group.headers.map((header) => {
                    const yon = header.column.getIsSorted();
                    const SiralamaIkonu = yon === "asc" ? ArrowUp : yon === "desc" ? ArrowDown : ArrowUpDown;
                    return (
                      <div key={header.id} role="columnheader" className="py-2.5">
                        {header.isPlaceholder ? null : (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 rounded-sm"
                            aria-label={`${String(header.column.columnDef.header)} sütununa göre sırala`}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <SiralamaIkonu aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div
              ref={kaydirmaRef}
              role="rowgroup"
              data-testid="segment-tablosu-govdesi"
              className="max-h-80 overflow-y-auto"
            >
              <div style={{ height: sanal.getTotalSize(), position: "relative" }}>
                {sanalSatirlar.map((virtualSatir) => {
                  const row = rows[virtualSatir.index];
                  const aktif = siraliSegmentler[aktifIndeks] === row.original;
                  return (
                    <div
                      key={row.id}
                      role="row"
                      tabIndex={0}
                      aria-rowindex={virtualSatir.index + 2}
                      aria-selected={aktif}
                      data-aktif={aktif ? "1" : "0"}
                      data-bas={row.original.bas}
                      data-kod={row.original.kod}
                      data-testid="segment-satiri"
                      onClick={(olay) => {
                        if (!(olay.target as HTMLElement).closest("button,input")) {
                          satiriCal(virtualSatir.index);
                        }
                      }}
                      onKeyDown={(olay) => {
                        if (
                          olay.target === olay.currentTarget &&
                          (olay.key === "Enter" || olay.key === " ")
                        ) {
                          olay.preventDefault();
                          satiriCal(virtualSatir.index);
                        }
                      }}
                      className="absolute left-0 grid w-full grid-cols-[minmax(112px,2fr)_minmax(84px,1.3fr)_minmax(64px,1fr)_minmax(64px,1fr)] gap-x-2 items-center border-b border-[var(--studio-border)] px-3 text-sm text-[var(--studio-fg)] outline-none hover:bg-[var(--studio-accent)]/8 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--studio-focus)] data-[aktif=1]:bg-[var(--studio-accent)]/12"
                      style={{
                        height: virtualSatir.size,
                        transform: `translateY(${virtualSatir.start}px)`,
                      }}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <div key={cell.id} role="cell" className="min-w-0 truncate py-2">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
              {rows.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-[var(--studio-fg-muted)]">
                  Eşleşen bölüm bulunamadı.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      <p className="text-right text-xs text-[var(--studio-fg-subtle)] tabular-nums">
        {rows.length.toLocaleString("tr")} / {segmentler.length.toLocaleString("tr")} bölüm
      </p>
    </section>
  );
}
