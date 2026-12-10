# Terimler sözlüğü

## Konuşmacı ayırma (diarization)

Bir ses kaydında kimin hangi zaman aralığında konuştuğunu bulma işidir. Sonuçta konuşma bölümleri konuşmacılara göre ayrılır.

**Arayüzde nerede görürsün:** Analiz sonuçlarındaki zaman çizelgesinde ve konuşmacı bölümlerinde.

## VAD

“Voice Activity Detection” kısaltmasıdır; sesin hangi bölümlerinde konuşma olduğunu bulur. Böylece sistem sessiz kısımları konuşmacı analizi için kullanmaz.

**Arayüzde nerede görürsün:** Gelişmiş görünümdeki Referans / Sistem / VAD zaman çizelgesinde.

## Ses izi / gömme

Bir ses parçasının konuşmacıyı ayırt etmeye yarayan özelliklerini sayılarla özetleyen temsildir. Sistem bu özetleri karşılaştırarak benzer ses parçalarını bulmaya çalışır.

**Arayüzde nerede görürsün:** Gelişmiş görünümde, hat ayrıntılarındaki benzerlik ısı haritasında.

## ECAPA-TDNN

Konuşma seslerinden konuşmacıyı tanımaya yarayan bir yapay zekâ modelidir. Ses parçalarını karşılaştırılabilir ses izlerine dönüştürür.

**Arayüzde nerede görürsün:** Analiz ayarlarında yöntem olarak ECAPA seçeneğinde ve hat ayrıntılarında.

## MFCC

Sesin tını ve benzeri özelliklerini sayılarla özetleyen bir yöntemdir. Konuşmacıları ayırmak için ses izi oluşturmada kullanılır.

**Arayüzde nerede görürsün:** Analiz ayarlarında yöntem olarak MFCC seçeneğinde.

## Kümeleme (AHC)

Birbirine benzeyen ses izlerini aynı grupta toplama işlemidir; her grup bir konuşmacıyı temsil eder. AHC, grupları benzerliklerine göre adım adım birleştirir.

**Arayüzde nerede görürsün:** Analiz sonuçlarındaki konuşmacı gruplarında ve gelişmiş hat ayrıntılarında.

## Eşik

Ses parçalarının aynı konuşmacıya ait sayılmaları için kullanılan sınırdır. Eşik değişince sistemin oluşturduğu konuşmacı gruplarının sayısı da değişebilir.

**Arayüzde nerede görürsün:** Analiz sekmesindeki Gelişmiş ayarlarda.

## DER

Konuşmacı ayırma sonucundaki toplam zaman hatasını ölçer; konuşmanın kaçırılması, fazladan konuşma sayılması veya yanlış kişiye verilmesi bu hataya katkı sağlar. Değer küçüldükçe sonuç genellikle daha iyidir.

**Arayüzde nerede görürsün:** Gelişmiş görünümdeki Doğruluk bölümünde.

## JER

Bulunan konuşmacıların zaman aralıklarının referansla ne kadar uyuştuğunu ölçer. Değer küçüldükçe sistemin sonucu referansa daha yakındır.

**Arayüzde nerede görürsün:** Gelişmiş görünümdeki Doğruluk bölümünde.

## Değişim F1

Sistemin bir konuşmacıdan diğerine geçişleri ne kadar doğru bulduğunu ölçer. Değer büyüdükçe bulunan geçişler referanstakilerle daha iyi uyuşur.

**Arayüzde nerede görürsün:** Gelişmiş görünümdeki Doğruluk bölümünde.

## Collar

Konuşma başlangıç ve bitişlerinin çevresinde ölçüm için kullanılan kısa zaman payıdır. Bu payın içindeki küçük sınır farkları doğruluk hesabına katılmaz.

**Arayüzde nerede görürsün:** Gelişmiş görünümdeki Doğruluk bölümünün ölçüm ayrıntılarında.

## Örtüşen konuşma

İki veya daha fazla kişinin aynı anda konuştuğu bölümdür. Bir kişinin konuşması bitmeden diğeri konuşmaya başlayabilir.

**Arayüzde nerede görürsün:** Sonuç zaman çizelgesinde üst üste gelen konuşmacı bölümlerinde; doğruluk ölçümünde de hesaba katılır.

## RTTM

Konuşmacıların hangi zamanlarda konuştuğunu satır satır kaydeden metin dosyası biçimidir. Analiz sonucunu başka araçlarda kullanmaya veya saklamaya yarar.

**Arayüzde nerede görürsün:** Sonuçlardan indirilen RTTM dosyasında ve gelişmiş görünümdeki ham RTTM alanında.

## Referans RTTM

Bir kayıtta kimin ne zaman konuştuğunu önceden belirten RTTM dosyasıdır. Sistem sonucu bununla karşılaştırılarak doğruluk ölçüleri hesaplanır.

**Arayüzde nerede görürsün:** Analiz sekmesindeki Gelişmiş ayarlarda dosya seçerken ve gelişmiş sonuç zaman çizelgesindeki Referans şeridinde.
