using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading.Tasks;

namespace MacUI.Desktop.Native
{
    internal sealed class WeatherPlace
    {
        internal string Label;
        internal double Latitude, Longitude;
        public override string ToString() { return Label; }
    }

    internal static class WidgetWeather
    {
        private sealed class Client : WebClient
        {
            protected override WebRequest GetWebRequest(Uri address)
            {
                var request = base.GetWebRequest(address);
                request.Timeout = 12000;
                return request;
            }
        }
        private static async Task<Dictionary<string, object>> Read(string url)
        {
            using (var client = new Client { Encoding = Encoding.UTF8 })
            using (var timeout = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(15)))
            using (timeout.Token.Register(client.CancelAsync))
                return Json.Parse(await client.DownloadStringTaskAsync(url));
        }
        internal static async Task<List<WeatherPlace>> Search(string name, string language)
        {
            var data = await Read("https://geocoding-api.open-meteo.com/v1/search?format=json&count=6&language=" +
                Uri.EscapeDataString(language.Split('-')[0]) + "&name=" + Uri.EscapeDataString(name.Trim()));
            return Json.Array(data, "results").OfType<Dictionary<string, object>>().Select(row => new WeatherPlace {
                Label = String.Join(" · ", new[] { "name", "admin1", "country" }.Select(k => Json.Text(row, k)).Where(v => v.Length > 0).Distinct()),
                Latitude = Json.Number(row, "latitude", Double.NaN), Longitude = Json.Number(row, "longitude", Double.NaN)
            }).Where(p => Math.Abs(p.Latitude) <= 90 && Math.Abs(p.Longitude) <= 180).ToList();
        }
        internal static async Task<Dictionary<string, object>> Forecast(double latitude, double longitude)
        {
            var data = await Read(String.Format(CultureInfo.InvariantCulture,
                "https://api.open-meteo.com/v1/forecast?latitude={0}&longitude={1}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto",
                latitude, longitude));
            return ParseForecast(data);
        }
        private static double Measurement(object value)
        {
            if (value == null) throw new FormatException("Weather measurement unavailable");
            double n = Convert.ToDouble(value, CultureInfo.InvariantCulture);
            if (Double.IsNaN(n) || Double.IsInfinity(n)) throw new FormatException("Invalid weather measurement");
            return n;
        }
        internal static Dictionary<string, object> ParseForecast(Dictionary<string, object> data)
        {
            var current = Json.Map(data, "current");
            var daily = Json.Map(data, "daily");
            return new Dictionary<string, object> {
                { "temperature", Measurement(current["temperature_2m"]) },
                { "code", (int)Measurement(current["weather_code"]) },
                { "high", Measurement(Json.Array(daily, "temperature_2m_max").First()) },
                { "low", Measurement(Json.Array(daily, "temperature_2m_min").First()) },
                { "fetchedUtc", DateTimeOffset.UtcNow.ToUnixTimeSeconds() }
            };
        }
        internal static string Condition(int code)
        {
            if (code == 0) return "clear";
            if (code >= 1 && code <= 3) return "cloud";
            if (code == 45 || code == 48) return "fog";
            if ((code >= 71 && code <= 77) || code == 85 || code == 86) return "snow";
            if (code >= 95 && code <= 99) return "storm";
            if (code >= 51 && code <= 82) return "rain";
            return "unknown";
        }
    }
}
