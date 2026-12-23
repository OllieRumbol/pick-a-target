using System.Text.Json.Serialization;

namespace PickATarget.Services;

/// <summary>
/// The body of a booking, exactly as in spec section 5.2. Every name is written out, because several do not
/// follow a pattern. Odd names and values, such as <c>alt_number_Ext</c> and <c>month-selectDate</c>, are correct.
/// </summary>
internal sealed record BookingPayload
{
    [JsonPropertyName("account_id")]
    public string AccountId { get; } = Club.AccountId;

    [JsonPropertyName("send_sms")]
    public bool SendSms { get; }

    [JsonPropertyName("location")]
    public string Location { get; } = Club.LocationId;

    [JsonPropertyName("start_date_time")]
    public required long StartDateTime { get; init; }

    [JsonPropertyName("duration")]
    public int Duration { get; } = 60;

    [JsonPropertyName("cost")]
    public int Cost { get; }

    [JsonPropertyName("type")]
    public string Type { get; } = "resource";

    [JsonPropertyName("resources")]
    public required IReadOnlyList<string> Resources { get; init; }

    [JsonPropertyName("fname")]
    public required string FirstName { get; init; }

    [JsonPropertyName("lname")]
    public required string LastName { get; init; }

    [JsonPropertyName("email")]
    public required string Email { get; init; }

    [JsonPropertyName("mobile_number")]
    public string MobileNumber { get; } = string.Empty;

    [JsonPropertyName("mobile_number_ext")]
    public string? MobileNumberExt { get; }

    [JsonPropertyName("alt_mobile_number")]
    public string AltMobileNumber { get; } = string.Empty;

    [JsonPropertyName("alt_number_Ext")]
    public string? AltNumberExt { get; }

    [JsonPropertyName("address")]
    public string? Address { get; }

    [JsonPropertyName("city")]
    public string? City { get; }

    [JsonPropertyName("state")]
    public string? State { get; }

    [JsonPropertyName("zip")]
    public string? Zip { get; }

    [JsonPropertyName("notes")]
    public string Notes { get; } = string.Empty;

    [JsonPropertyName("birth_month_date")]
    public string BirthMonthDate { get; } = "month-selectDate";

    [JsonPropertyName("birth_year")]
    public string BirthYear { get; } = string.Empty;

    /// <summary>
    /// Text that holds JSON, not an object. The additional archer is always empty (spec section 3).
    /// </summary>
    [JsonPropertyName("booking_addnl_fields")]
    public string BookingAdditionalFields { get; } = """{"ADDITIONAL ARCHER":""}""";

    [JsonPropertyName("payment_required")]
    public bool PaymentRequired { get; }

    [JsonPropertyName("timezone")]
    public string Timezone { get; } = "Europe/London";
}
