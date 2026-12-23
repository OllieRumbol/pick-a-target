using System.Text.Json.Serialization;

namespace PickATarget.Services.Enums;

/// <summary>
/// What happened to one hour (spec section 6.5). The JSON names are the ones in plan section 3.3.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<BookingOutcome>))]
public enum BookingOutcome
{
    /// <summary>No clear answer, so the hour may be booked.</summary>
    [JsonStringEnumMemberName("notKnown")]
    NotKnown,

    [JsonStringEnumMemberName("booked")]
    Booked,

    [JsonStringEnumMemberName("taken")]
    Taken,

    /// <summary>Picktime refused the hour for another reason, such as a bad token.</summary>
    [JsonStringEnumMemberName("notBooked")]
    NotBooked,
}
